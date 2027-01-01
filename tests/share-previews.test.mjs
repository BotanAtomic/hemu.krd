import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { matchesGlob } from "node:path";
import test from "node:test";
import vm from "node:vm";
import { collections } from "../functions/collections.mjs";
import { createHandler } from "../functions/handler.mjs";
import { LISTING_HEADERS, WORDS } from "../functions/listing-page.mjs";
import { SELLER_WORDS } from "../functions/seller-page.mjs";
import {
  BACKENDS,
  CACHE,
  RESERVED_USERNAMES,
  SECURITY_HEADERS,
  UNAVAILABLE_PAGE,
  API_TIMEOUT_MS,
  applyCard,
  compactUuid,
  createIndexSource,
  formatPrice,
  parseBackends,
  publicImageUrl,
  routeFor,
  truncate,
  uuidFromPublicId,
} from "../functions/preview.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const INDEX = await read("index.html");
const envText = await read("functions/.env");
const backend = BACKENDS.staging;
const API = backend.apiUrl;
const PROD_API = BACKENDS.production.apiUrl;
const PROD_STORAGE = "https://spfwebddkaxvqslyxvln.supabase.co/storage/v1/render/image/public";
const STORAGE = "https://vtuvotfgjhpkygrzxlom.supabase.co/storage/v1/render/image/public";
const PROD_FILES = "https://spfwebddkaxvqslyxvln.supabase.co/storage/v1/object/public";
const FILES = "https://vtuvotfgjhpkygrzxlom.supabase.co/storage/v1/object/public";
const CDN = "https://media.hemu.krd";
const LRI = String.fromCodePoint(0x2066);
const PDI = String.fromCodePoint(0x2069);
const RLO = String.fromCodePoint(0x202e);
const ltr = (value) => `${LRI}${value}${PDI}`;

const LISTING_ID = "11b9df38-f307-42d7-9000-47b7d6a9ba4f";
const SELLER_ID = "339eca51-9761-47b7-a790-41dba72b280a";
const LISTING_PATH = `/listing/${compactUuid(LISTING_ID)}`;
const SHOP_PATH = `/users/${SELLER_ID}/listings?limit=48&total=false`;
const PROFILE_PATH = `/u/${compactUuid(SELLER_ID)}`;

const listing = (overrides = {}) => ({
  id: LISTING_ID,
  title: "Toyota Corolla 2022, one owner",
  status: "active",
  price: 18500,
  currency: "USD",
  condition: "good",
  description: "45,000 km.\n\nOne owner, full service history,   no accidents. Call or message for details.",
  location: {
    id: "205", kind: "neighborhood", name: "Italian Village 1",
    names: { english: "Italian Village 1" },
    parentCity: { id: "1", name: "Hewlêr", names: { english: "Hewlêr", sorani: "هەولێر" } },
  },
  images: [
    { id: "b", sortIndex: 1, isCover: false, width: 540, height: 720, fullUrl: `${STORAGE}/listing-media/b/full.jpg?width=720&height=720&quality=82&resize=contain`, cardUrl: "" },
    { id: "a", sortIndex: 0, isCover: true, width: 1080, height: 1440, fullUrl: `${STORAGE}/listing-media/a/full.jpg?width=720&height=720&quality=82&resize=contain`, cardUrl: "" },
  ],
  ...overrides,
});

const profile = (overrides = {}) => ({
  id: SELLER_ID,
  name: "Rêbaz Hewramî",
  username: "rebaz.hewrami",
  stats: { active: 19, sold: 2, followers: 1, following: 2 },
  location: { id: "1", kind: "city", name: "Hewlêr", names: { english: "Hewlêr" } },
  avatarUrl: `${STORAGE}/avatars/${SELLER_ID}/x/full.jpg?width=512&height=512&quality=80&resize=cover`,
  official: false, joinedAt: "2026-10-25T00:52:24Z", blockedByMe: false, blockedMe: false, isFollowed: false,
  ...overrides,
});

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Fake backends: `routes` answer staging, `prodRoutes` production; every call is recorded. */
function fakeFetch(routes, prodRoutes = {}) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url) === "https://hemu.krd/index.html") return new Response(INDEX, { status: 200 });
    const prod = String(url).startsWith(PROD_API);
    const route = (prod ? prodRoutes : routes)[String(url).slice((prod ? PROD_API : API).length)];
    if (!route) return json(404, { code: "NOT_FOUND" });
    return typeof route === "function" ? route(init) : route.clone();
  };
  impl.calls = calls;
  return impl;
}

async function request(fetchImpl, path, { method = "GET", host = "hemu.krd", backends = [backend], log = () => {} } = {}) {
  const handler = createHandler({ backends, fetchImpl, log });
  const res = {
    statusCode: 0, headers: {}, body: undefined, headersSent: false,
    setHeader(key, value) { this.headers[key.toLowerCase()] = value; },
    end(body) { this.body = body === undefined ? "" : Buffer.from(body).toString("utf8"); this.headersSent = true; },
  };
  await handler({ method, url: path, headers: { "x-forwarded-host": host } }, res);
  return res;
}

const head = (html) => html.slice(0, html.indexOf("</head>"));
const tag = (html, key) => {
  const match = new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)" />`, "u").exec(head(html));
  return match ? match[1] : null;
};
const title = (html) => /<title>([^<]*)<\/title>/u.exec(html)[1];
const PREVIEW = /[ \t]*(?:<title>[^<]*<\/title>|<meta\s+(?:name="(?:description|twitter:[a-z:_]+)"|property="og:[a-z:_]+")\s[^>]*>)[ \t]*\n?/gu;

test("compact ids round-trip like the app, and malformed ids are refused", () => {
  const compact = compactUuid(LISTING_ID);
  assert.equal(compact.length, 22);
  assert.equal(uuidFromPublicId(compact), LISTING_ID);
  assert.equal(uuidFromPublicId(LISTING_ID.toUpperCase()), LISTING_ID);
  for (const bad of ["", "x", `${compact}A`, compact.slice(0, 21), `${compact.slice(0, 21)}B`, "11b9df38-f307-02d7-9000-47b7d6a9ba4f", "../../etc/passwd", "%2e%2e"]) {
    assert.equal(uuidFromPublicId(bad), null, bad);
  }
});

test("routes: listing and /u ids canonicalize to the compact link; usernames follow the backend rule", () => {
  assert.deepEqual(routeFor(`/listing/${LISTING_ID}`), { kind: "listing", id: LISTING_ID, url: `https://hemu.krd${LISTING_PATH}` });
  assert.equal(routeFor(`/u/${compactUuid(SELLER_ID)}`).url, `https://hemu.krd/u/${compactUuid(SELLER_ID)}`);
  assert.deepEqual(routeFor("/Seller.One"), { kind: "username", username: "seller.one", url: "https://hemu.krd/seller.one" });
  for (const ok of ["abc", "a_b", "a.b.c", "x".repeat(20), "007", "seller_one", "hemu"]) assert.equal(routeFor(`/${ok}`)?.username, ok, ok);
  for (const bad of ["ab", "x".repeat(21), ".abc", "abc.", "_abc", "abc_", "a..b", "a._b", "a-b", "a b", "ab%63", "abç", "اسم"]) {
    assert.equal(routeFor(`/${bad}`), null, bad);
  }
  for (const reserved of ["privacy", "terms", "support", "signup", "admin", "listing", "index.html", "404.html", "lang.js", "og.jpg", "favicon.png", "legal.css"]) {
    assert.equal(routeFor(`/${reserved}`), null, reserved);
  }
  for (const other of ["/", "/listing/x", "/listing/a/b", "/u/x", "/a/b/c", "/auth/captcha", `/listing/${LISTING_ID}/x`]) assert.equal(routeFor(other), null, other);
});

test("prices read like the app's English formatPrice, in the listing's own currency", () => {
  const cases = [
    [{ price: 13448, currency: "USD" }, ltr("$13,448")],
    [{ price: 0, currency: "USD" }, "Free"],
    [{ price: null, currency: "USD" }, ""],
    [{ price: null, priceLabel: "See pay", currency: "USD" }, "See pay"],
    [{ price: 250000, currency: "IQD" }, ltr("IQD 250,000")],
    [{ price: 34715000, currency: "IQD" }, ltr("IQD 34,715,000")],
    [{ price: 1234, currency: "TRY" }, ltr("₺1,234")],
    [{ price: 1234, currency: "SYP" }, ltr("1,234 SP")],
    [{ price: 1234, currency: "IRR" }, ltr("1,234 تومان")],
    [{ price: 600, currency: "USD", priceUnit: "month" }, `${ltr("$600")} / month`],
    [{ price: 50, currency: "USD", priceUnit: "from" }, `From ${ltr("$50")}`],
    [{ price: 12.5, currency: "USD" }, ltr("$12.5")],
    [{ price: 5, currency: "EUR" }, ""],
    [{ price: -1, currency: "USD" }, ""],
    [{ price: Number.NaN, currency: "USD" }, ""],
  ];
  for (const [input, expected] of cases) assert.equal(formatPrice(input), expected, JSON.stringify(input));
});

test("descriptions collapse whitespace and cut near 150 characters at a word boundary", () => {
  assert.equal(truncate("  short\n\ttext  ", 150), "short text");
  const long = `${"word ".repeat(40)}end`;
  const cut = truncate(long, 150);
  assert(cut.endsWith("word…"), cut);
  assert(Array.from(cut).length <= 150);
  assert.equal(truncate("x".repeat(200), 150), `${"x".repeat(149)}…`);
  // Graphemes are never split: a family emoji stays whole.
  const family = "👨‍👩‍👧";
  assert.equal(truncate(family.repeat(10), 5), `${family.repeat(4)}…`);
});

test("listing card: first photo, title with price, city · condition · description", async () => {
  const fetchImpl = fakeFetch({ [`/listings/${LISTING_ID}`]: json(200, listing()) });
  const res = await request(fetchImpl, LISTING_PATH);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["cache-control"], CACHE.found);
  assert.equal(title(res.body), `Toyota Corolla 2022, one owner · ${ltr("$18,500")}`);
  assert.equal(tag(res.body, "og:title"), title(res.body));
  assert.equal(tag(res.body, "og:type"), "website");
  assert.equal(tag(res.body, "og:url"), `https://hemu.krd${LISTING_PATH}`);
  assert.equal(tag(res.body, "og:site_name"), "hemû");
  const description = "Hewlêr · Good · 45,000 km. One owner, full service history, no accidents. Call or message for details.";
  assert.equal(tag(res.body, "og:description"), description);
  assert.equal(tag(res.body, "description"), description);
  // The stored file, at its own size: Supabase must never resize a photo.
  assert.equal(tag(res.body, "og:image"), `${FILES}/listing-media/a/full.jpg`);
  assert.equal(tag(res.body, "og:image:width"), "1080");
  assert.equal(tag(res.body, "og:image:height"), "1440");
  assert.equal(tag(res.body, "og:image:type"), null);
  assert.equal(tag(res.body, "og:image:alt"), "Toyota Corolla 2022, one owner");
  assert.equal(tag(res.body, "twitter:card"), "summary_large_image");
  // One backend call, pinned to the database region, no credentials.
  const api = fetchImpl.calls.filter(({ url }) => url.startsWith(API));
  assert.equal(api.length, 1);
  assert.equal(api[0].url, `${API}/listings/${LISTING_ID}`);
  assert.equal(api[0].init.headers["x-region"], "eu-west-1");
  assert(!("Authorization" in api[0].init.headers) && !("apikey" in api[0].init.headers));
  assert.equal(api[0].init.redirect, "error");
  assert.equal(res.headers["set-cookie"], undefined);
});

test("listing parts that are missing are left out, and an unknown photo size gives no dimensions", async () => {
  const body = listing({ price: null, condition: "mystery", description: "", location: null, images: [{ ...listing().images[0], fullUrl: `${CDN}/listing-media/b/full.jpg?width=720&height=720&quality=82`, width: 200, height: 100 }] });
  const res = await request(fakeFetch({ [`/listings/${LISTING_ID}`]: json(200, body) }), LISTING_PATH);
  assert.equal(title(res.body), "Toyota Corolla 2022, one owner");
  assert.equal(tag(res.body, "og:description"), null);
  assert.equal(tag(res.body, "description"), null);
  assert.equal(tag(res.body, "og:image:width"), null);
  const noPhoto = await request(fakeFetch({ [`/listings/${LISTING_ID}`]: json(200, listing({ images: [] })) }), LISTING_PATH);
  assert.equal(tag(noPhoto.body, "og:image"), "https://hemu.krd/og.jpg");
  assert.equal(tag(noPhoto.body, "og:image:width"), "1200");
});

test("hostile listing text is escaped, cleaned and capped; Kurdish, Arabic and emoji stay intact", async () => {
  const hostile = `"><script>alert('x')</script>\n<b>&amp;${RLO}evil`;
  const res = await request(
    fakeFetch({ [`/listings/${LISTING_ID}`]: json(200, listing({ title: hostile, description: "کوردی 🚗 عربي\n\nسەیارە" })) }),
    LISTING_PATH,
  );
  const h = head(res.body);
  assert(!h.includes("<script>alert"), "no markup injected");
  assert(!h.includes(RLO), "bidi override removed");
  assert.equal(tag(res.body, "og:title"), `&quot;&gt;&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt; &lt;b&gt;&amp;amp;evil · ${ltr("$18,500")}`);
  assert(title(res.body).startsWith("&quot;&gt;&lt;script&gt;"));
  assert.equal(tag(res.body, "og:description"), "Hewlêr · Good · کوردی 🚗 عربي سەیارە");
  const longTitle = await request(fakeFetch({ [`/listings/${LISTING_ID}`]: json(200, listing({ title: "ب".repeat(500) })) }), LISTING_PATH);
  assert(Array.from(tag(longTitle.body, "og:title")).length < 130);
});

test("a listing image that is not the backend's own public storage is never used", () => {
  for (const bad of [
    "https://evil.example/storage/v1/render/image/public/a.jpg",
    "http://vtuvotfgjhpkygrzxlom.supabase.co/storage/v1/render/image/public/a.jpg",
    "https://vtuvotfgjhpkygrzxlom.supabase.co/storage/v1/object/sign/listing-media/a.jpg?token=x",
    "https://vtuvotfgjhpkygrzxlom.supabase.co/storage/v1/render/image/public/a.jpg?token=x",
    "https://user:pw@vtuvotfgjhpkygrzxlom.supabase.co/storage/v1/render/image/public/a.jpg",
    "javascript:alert(1)",
    "",
    null,
  ]) assert.equal(publicImageUrl(bad, API), null, String(bad));
  assert.equal(publicImageUrl(`${STORAGE}/a.jpg?width=720`, API), `${FILES}/a.jpg`);
  assert.equal(publicImageUrl(`${FILES}/a.jpg`, API), `${FILES}/a.jpg`);
  assert.equal(publicImageUrl(`${CDN}/listing-media/a/full.jpg?width=720`, API), `${CDN}/listing-media/a/full.jpg?width=720`);
  for (const bad of [`${CDN}/other/a.jpg`, `${CDN}/listing-media/a.jpg?token=x`, "http://media.hemu.krd/listing-media/a.jpg"]) {
    assert.equal(publicImageUrl(bad, API), null, bad);
  }
});

test("sold listings say so: from the LISTING_SOLD notice, and from a sold payload with its title", async () => {
  const notice = await request(fakeFetch({ [`/listings/${LISTING_ID}`]: json(404, { code: "LISTING_SOLD", status: 404 }) }), LISTING_PATH);
  assert.equal(title(notice.body), "Sold on hemû");
  assert.equal(tag(notice.body, "og:description"), "This listing is no longer available. See more on hemû.");
  assert.equal(tag(notice.body, "og:image"), "https://hemu.krd/og.jpg");
  assert.equal(tag(notice.body, "og:url"), `https://hemu.krd${LISTING_PATH}`);
  const payload = await request(fakeFetch({ [`/listings/${LISTING_ID}`]: json(200, listing({ status: "sold" })) }), LISTING_PATH);
  assert.equal(title(payload.body), "Sold · Toyota Corolla 2022, one owner");
  assert.equal(tag(payload.body, "og:image"), "https://hemu.krd/og.jpg");
});

test("profile card by username and by id, with and without a username, avatar or listings", async () => {
  const byName = await request(fakeFetch({ "/users/by-username/rebaz.hewrami": json(200, profile()) }), "/Rebaz.Hewrami");
  assert.equal(title(byName.body), "Rêbaz Hewramî on hemû");
  assert.equal(tag(byName.body, "og:description"), "@rebaz.hewrami · 19 listings · Hewlêr");
  assert.equal(tag(byName.body, "og:type"), "profile");
  assert.equal(tag(byName.body, "og:url"), "https://hemu.krd/rebaz.hewrami");
  assert.equal(tag(byName.body, "og:image"), `${FILES}/avatars/${SELLER_ID}/x/full.jpg`);
  assert.equal(tag(byName.body, "og:image:alt"), "Rêbaz Hewramî");
  assert.equal(tag(byName.body, "twitter:card"), "summary");

  const path = `/u/${compactUuid(SELLER_ID)}`;
  const byId = await request(
    fakeFetch({ [`/users/${SELLER_ID}`]: json(200, profile({ username: null, avatarUrl: undefined, stats: { active: 1 }, location: undefined })) }),
    path,
  );
  assert.equal(tag(byId.body, "og:description"), "1 listing");
  assert.equal(tag(byId.body, "og:url"), `https://hemu.krd${path}`);
  assert.equal(tag(byId.body, "og:image"), "https://hemu.krd/og.jpg");
  assert.equal(tag(byId.body, "og:image:width"), "1200");

  // A lookup that answers with someone else's handle or id is not trusted.
  const mismatch = await request(fakeFetch({ "/users/by-username/rebaz.hewrami": json(200, profile({ username: "other" })) }), "/rebaz.hewrami");
  assert.equal(mismatch.body, INDEX);
});

/** The page of a listing nobody can see any more, under the site's own preview tags. */
const assertGone = (html, name) => {
  assert(html.includes(`>${WORDS.ckb.goneTitle}</span>`), name);
  assert(html.includes('<a class="cta" href="/app">'), name);
  assert.deepEqual(head(html).match(PREVIEW), INDEX.match(PREVIEW), name);
};

test("a listing nobody can see gets its own page, a failure the site's page unchanged, both with HTTP 200", async () => {
  const cases = [
    ["not found", json(404, { code: "NOT_FOUND" }), CACHE.notFound],
    ["blocked/hidden payload", json(200, listing({ status: "hidden" })), CACHE.notFound],
    ["wrong id", json(200, listing({ id: SELLER_ID })), CACHE.notFound],
    ["server error", json(500, { code: "INTERNAL_ERROR" }), CACHE.error],
    ["rate limited", json(429, { code: "RATE_LIMITED" }), CACHE.error],
    ["refused", json(403, {}), CACHE.error],
    ["request timeout", json(408, {}), CACHE.error],
    ["bad request", json(400, { code: "VALIDATION_ERROR" }), CACHE.notFound],
    ["not JSON", new Response("<html>", { status: 200 }), CACHE.error],
    ["too large", new Response("x".repeat(300 * 1024), { status: 200 }), CACHE.error],
    ["network failure", () => Promise.reject(new TypeError("fetch failed")), CACHE.error],
    // A backend that never answers. AbortSignal.timeout does not keep Node alive, so this test does.
    ["timeout", (init) => new Promise((_, reject) => {
      const keepAlive = setTimeout(() => {}, 10_000);
      init.signal.addEventListener("abort", () => { clearTimeout(keepAlive); reject(init.signal.reason); });
    }), CACHE.error],
  ];
  for (const [name, response, cache] of cases) {
    const started = Date.now();
    const res = await request(fakeFetch({ [`/listings/${LISTING_ID}`]: response }), LISTING_PATH);
    assert.equal(res.statusCode, 200, name);
    if (cache === CACHE.notFound) assertGone(res.body, name);
    else assert.equal(res.body, INDEX, name);
    assert.equal(res.headers["cache-control"], cache, name);
    assert(Date.now() - started < 4000, `${name} is bounded by the timeout`);
  }
});

test("paths that name nothing previewable never reach the backend", async () => {
  for (const path of ["/listing/x", "/u/%2e%2e%2fadmin", "/privacy", "/a..b", `/listing/${LISTING_ID}?x=<script>`.replace("?", "%3F")]) {
    const fetchImpl = fakeFetch({});
    const res = await request(fetchImpl, path);
    assert.equal(res.body, INDEX, path);
    assert.equal(fetchImpl.calls.filter(({ url }) => url.startsWith(API)).length, 0, path);
  }
  // The query string is ignored, never reflected.
  const res = await request(fakeFetch({ [`/listings/${LISTING_ID}`]: json(200, listing()) }), `${LISTING_PATH}?reflected="><script>`);
  assert(!res.body.includes("reflected"));
  assert.equal(tag(res.body, "og:url"), `https://hemu.krd${LISTING_PATH}`);
});

test("a seller whose listings cannot be read gets the site's page with their preview tags: the rest of index.html is byte-identical", async () => {
  const res = await request(fakeFetch({ [`/users/${SELLER_ID}`]: json(200, profile()) }), PROFILE_PATH);
  assert.notEqual(res.body, INDEX);
  assert.equal(res.headers["cache-control"], CACHE.error, "asked again soon");
  assert.equal(res.body.replace(PREVIEW, ""), INDEX.replace(PREVIEW, ""));
  assert.equal(res.body.slice(res.body.indexOf("</head>")), INDEX.slice(INDEX.indexOf("</head>")));
  // The tags sit where the old ones were, in the same order of kinds.
  assert(head(res.body).indexOf("<title>") > head(res.body).indexOf('<script src="/lang.js">'));
  assert.equal(applyCard("<html><body></body></html>", { title: "x" }), null);
});

test("HEAD answers headers only; other methods are refused; security headers match firebase.json", async () => {
  const fetchImpl = fakeFetch({ [`/listings/${LISTING_ID}`]: json(200, listing()) });
  const get = await request(fetchImpl, LISTING_PATH);
  const headRes = await request(fetchImpl, LISTING_PATH, { method: "HEAD" });
  assert.equal(headRes.statusCode, 200);
  assert.equal(headRes.body, "");
  assert.equal(headRes.headers["content-length"], get.headers["content-length"]);
  const post = await request(fetchImpl, LISTING_PATH, { method: "POST" });
  assert.equal(post.statusCode, 405);
  assert.equal(post.headers.allow, "GET, HEAD");

  // Hosting applies firebase.json's headers over the function's, the last matching rule winning.
  const { headers: rules } = JSON.parse(await read("firebase.json")).hosting;
  const legacy = rules.find((rule) => rule.regex && new RegExp(rule.regex, "u").test("/index.html"));
  const hosted = (...sources) => {
    const matched = [legacy, ...sources.map((source) => rules.find((rule) => rule.source === source))];
    return Object.fromEntries(matched.flatMap((rule) => rule.headers).map(({ key, value }) => [key, value]));
  };
  const { "Cache-Control": ignored, ...site } = hosted("**");
  assert.deepEqual({ ...SECURITY_HEADERS }, site);
  const { "Cache-Control": alsoIgnored, ...listingRule } = hosted("**", "/listing/**");
  assert.deepEqual({ ...LISTING_HEADERS }, listingRule);
  assert(rules.findIndex((rule) => rule.source === "/listing/**") > rules.findIndex((rule) => rule.source === "**"));
  const profilePage = await request(fakeFetch({ [`/users/${SELLER_ID}`]: json(200, profile()) }), PROFILE_PATH);
  for (const [headers, res] of [[site, profilePage], [listingRule, get]]) {
    for (const [key, value] of Object.entries(headers)) assert.equal(res.headers[key.toLowerCase()], value, key);
  }
  // Even if the seller catalog failed and their preview uses the landing shell, no profile is indexable.
  assert.equal(profilePage.headers["x-robots-tag"], "noindex, follow");
  const shop = await request(fakeFetch({ [`/users/${SELLER_ID}`]: json(200, profile()), [SHOP_PATH]: json(200, { items: [] }) }), PROFILE_PATH);
  for (const [key, value] of Object.entries(LISTING_HEADERS)) assert.equal(shop.headers[key.toLowerCase()], value, key);
  const { "Cache-Control": notCompared, ...sellerRule } = hosted("**", "/u/**");
  assert.deepEqual({ ...LISTING_HEADERS }, sellerRule);
  // Site pages such as /privacy have the shape of a username, so that rule may only add the photo hosts, never noindex.
  const { rewrites } = JSON.parse(await read("firebase.json")).hosting;
  const usernameRule = rules.find((rule) => rule.regex && new RegExp(rule.regex, "u").test("/seller.one") && rule !== legacy);
  assert(rewrites.some((rule) => rule.run && rule.regex === usernameRule.regex));
  assert.deepEqual(usernameRule.headers, [{ key: "Content-Security-Policy", value: LISTING_HEADERS["Content-Security-Policy"] }]);
  assert.equal(get.headers["content-type"], "text/html; charset=utf-8");
});

test("index.html comes from this site's own Hosting only, and a failed read degrades without a 5xx", async () => {
  const urls = [];
  let fail = false;
  let now = 0;
  const source = createIndexSource(async (url) => {
    urls.push(url);
    if (fail) throw new Error("down");
    return new Response(INDEX, { status: 200 });
  }, () => now);
  assert.equal(await source("evil.example"), INDEX);
  assert.equal(await source("hemu-fd2f4--pr-44-abc123.web.app"), INDEX);
  assert.equal(await source("hemu.krd"), INDEX);
  assert.deepEqual(urls, ["https://hemu.krd/index.html", "https://hemu-fd2f4--pr-44-abc123.web.app/index.html"]);
  fail = true;
  now = 10 * 60_000;
  assert.equal(await source("hemu.krd"), INDEX, "stale copy when Hosting cannot be read");

  const handler = createHandler({ backends: [backend], fetchImpl: fakeFetch({}), indexSource: async () => null, log: () => {} });
  const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = String(b ?? ""); } };
  await handler({ method: "GET", url: "/seller.one", headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, UNAVAILABLE_PAGE);
  assert.equal(res.headers["cache-control"], "no-store");
  assert.throws(() => createHandler({ backends: [] }));
  assert.throws(() => createHandler({ backends: [{ name: "evil", apiUrl: "https://evil.example", region: "x" }] }));
});

test("logs carry the outcome and an id only", async () => {
  const lines = [];
  const handler = createHandler({ backends: [backend], fetchImpl: fakeFetch({ "/users/by-username/rebaz.hewrami": json(200, profile()) }), log: (line) => lines.push(line) });
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end() {} };
  await handler({ method: "GET", url: "/rebaz.hewrami", headers: {} }, res);
  await handler({ method: "GET", url: "/nobody.here", headers: {} }, res);
  assert.deepEqual(lines.map((line) => JSON.parse(line)), [
    { preview: "username", outcome: "found", id: SELLER_ID, backend: "staging" },
    { preview: "username", outcome: "notFound", id: null, backend: null },
  ]);
  assert(!lines.join("").includes("rebaz") && !lines.join("").includes("nobody"));
});

// --- Production first, staging as fallback -----------------------------------

const BOTH = [BACKENDS.production, BACKENDS.staging];
const prodCalls = (fetchImpl) => fetchImpl.calls.filter(({ url }) => url.startsWith(PROD_API));
const stagingCalls = (fetchImpl) => fetchImpl.calls.filter(({ url }) => url.startsWith(API));
const never = (init) => new Promise((_, reject) => {
  const keepAlive = setTimeout(() => {}, 10_000);
  init.signal.addEventListener("abort", () => { clearTimeout(keepAlive); reject(init.signal.reason); });
});
const lookupPath = `/listings/${LISTING_ID}`;
const prodListing = listing({ title: "From production", images: [{ ...listing().images[1], fullUrl: `${PROD_STORAGE}/listing-media/p/full.jpg?width=720&height=720&resize=contain` }] });

test("found in production: staging is never called, long cache, backend logged", async () => {
  const lines = [];
  const fetchImpl = fakeFetch({ [lookupPath]: json(200, listing()) }, { [lookupPath]: json(200, prodListing) });
  const res = await request(fetchImpl, LISTING_PATH, { backends: BOTH, log: (line) => lines.push(line) });
  assert.equal(title(res.body), `From production · ${ltr("$18,500")}`);
  assert.equal(res.headers["cache-control"], CACHE.found);
  assert.equal(prodCalls(fetchImpl).length, 1);
  assert.equal(prodCalls(fetchImpl)[0].init.headers["x-region"], "eu-central-1");
  assert.equal(stagingCalls(fetchImpl).length, 0);
  assert.deepEqual(JSON.parse(lines[0]), { preview: "listing", outcome: "found", id: LISTING_ID, backend: "production" });
  // The image comes from production's own storage.
  assert(tag(res.body, "og:image").startsWith(PROD_FILES));
});

test("clean not-found in production falls back to staging with the long cache", async () => {
  for (const missing of [json(404, { code: "NOT_FOUND" }), json(200, listing({ status: "hidden" }))]) {
    const lines = [];
    const fetchImpl = fakeFetch({ [lookupPath]: json(200, listing()) }, { [lookupPath]: missing });
    const res = await request(fetchImpl, LISTING_PATH, { backends: BOTH, log: (line) => lines.push(line) });
    assert.equal(title(res.body), `Toyota Corolla 2022, one owner · ${ltr("$18,500")}`);
    assert.equal(res.headers["cache-control"], CACHE.found);
    assert.equal(prodCalls(fetchImpl).length, 1);
    assert.equal(stagingCalls(fetchImpl).length, 1);
    assert.equal(JSON.parse(lines[0]).backend, "staging");
    assert(tag(res.body, "og:image").startsWith(FILES));
  }
});

test("a production error or timeout still tries staging, and any answer then carries the short cache", async () => {
  const failures = [
    json(500, { code: "INTERNAL_ERROR" }),
    json(429, { code: "RATE_LIMITED" }),
    new Response("<html>", { status: 200 }),
    new Response("x".repeat(300 * 1024), { status: 200 }),
    () => Promise.reject(new TypeError("fetch failed")),
    never,
  ];
  for (const failure of failures) {
    const found = await request(fakeFetch({ [lookupPath]: json(200, listing()) }, { [lookupPath]: failure }), LISTING_PATH, { backends: BOTH });
    assert.equal(title(found.body), `Toyota Corolla 2022, one owner · ${ltr("$18,500")}`);
    assert.equal(found.headers["cache-control"], CACHE.error);
    // Nothing anywhere after an error: generic page, short cache.
    const nowhere = await request(fakeFetch({}, { [lookupPath]: failure }), LISTING_PATH, { backends: BOTH });
    assert.equal(nowhere.body, INDEX);
    assert.equal(nowhere.headers["cache-control"], CACHE.error);
  }
  // Staging failing after a clean production miss is also an error.
  const stagingDown = await request(fakeFetch({ [lookupPath]: json(500, {}) }), LISTING_PATH, { backends: BOTH });
  assert.equal(stagingDown.headers["cache-control"], CACHE.error);
});

const cdnPhoto = (name, more) => ({ width: 1080, height: 1440, cardUrl: "", fullUrl: `${CDN}/listing-media/${name}/full.jpg?width=720&height=720&quality=82`, ...more });
const listingPageFor = async (overrides) =>
  (await request(fakeFetch({ [`/listings/${LISTING_ID}`]: json(200, listing(overrides)) }), LISTING_PATH)).body;
/** What a visitor in `language` reads: the other languages' texts are hidden by the stylesheet. */
const visibleText = (html, language) =>
  html.slice(html.indexOf("<main"))
    .replace(/<span data-l="([a-z]+)"[^>]*>([^<]*)<\/span>/gu, (_, code, text) => (code === language ? text : ""))
    .replace(/<(?:svg|script)[\s\S]*?<\/(?:svg|script)>/gu, "")
    .replace(/<[^>]+>/gu, "\n");

test("a listing link shows the listing itself in the visitor's language, photos from the CDN, cover first", async () => {
  const fetchImpl = fakeFetch({
    [`/listings/${LISTING_ID}`]: json(200, listing({
      condition: "used",
      price: 34715000,
      currency: "IQD",
      seller: { id: SELLER_ID, name: "Rêbaz Hewramî", username: "rebaz.hewrami" },
      images: [cdnPhoto("b", { sortIndex: 1 }), cdnPhoto("a", { sortIndex: 0, isCover: true }), { fullUrl: "https://evil.example/c.jpg", sortIndex: 2 }],
    })),
  });
  const { body } = await request(fetchImpl, LISTING_PATH);
  assert.equal(fetchImpl.calls.find(({ url }) => url.startsWith(API)).init.headers["X-App-Version"], "android/1.0.28");
  const expected = {
    ckb: [ltr("IQD ٣٤٬٧١٥٬٠٠٠"), "هەولێر · بەکارهاتوو", "پەیوەندی بە فرۆشیارەوە بکە"],
    ku: [ltr("IQD 34.715.000"), "Hewlêr · Bikaranînî", "Têkilî bi firoşkar re"],
    en: [ltr("IQD 34,715,000"), "Hewlêr · Used", "Contact seller"],
    ar: [ltr("IQD ٣٤٬٧١٥٬٠٠٠"), "هەولێر · مستعمل", "التواصل مع البائع"],
    tr: [ltr("IQD 34.715.000"), "Hewlêr · İkinci el", "Satıcıya ulaş"],
    fa: [ltr("IQD ۳۴٬۷۱۵٬۰۰۰"), "هەولێر · کارکرده", "ارتباط با فروشنده"],
  };
  assert.deepEqual(Object.keys(WORDS), Object.keys(expected));
  for (const [language, texts] of Object.entries(expected)) {
    for (const text of texts) assert(visibleText(body, language).includes(text), `${language}: ${text}`);
    assert(body.includes(`html[data-lang="${language}"] [data-l="${language}"]`), language);
  }
  assert(body.includes(">45,000 km.\n\nOne owner, full service history, no accidents. Call or message for details.</p>"));
  assert.deepEqual([...body.matchAll(/<img src="([^"]+)"/gu)].map(([, url]) => url.replaceAll("&amp;", "&")), ["a", "b"].map((name) => cdnPhoto(name).fullUrl));
  assert.equal(tag(body, "og:image:width"), "540");
  assert(!body.includes("Rêbaz") && !body.includes("rebaz"), "the seller is not named");
  assert.equal(title(body), `Toyota Corolla 2022, one owner · ${ltr("IQD 34,715,000")}`);
});

test("a listing without a price, a condition, photos or a description simply leaves them out", async () => {
  const body = await listingPageFor({ price: null, condition: null, images: [], description: null, location: null });
  assert(body.includes('<h1><bdi>Toyota Corolla 2022, one owner</bdi></h1>'));
  for (const part of ['class="price"', 'class="facts"', 'class="photos"', 'class="about"', "undefined", "null"]) {
    assert(!body.slice(body.indexOf("<body>")).includes(part), part);
  }
  // Toman and Syrian pounds sit on the other side of the amount in right-to-left languages, as in the app.
  const toman = await listingPageFor({ price: 1500, currency: "IRR", priceUnit: "day" });
  assert(visibleText(toman, "ckb").includes(`${ltr("تومان ١٬٥٠٠")} / ڕۆژ`));
  assert(visibleText(toman, "en").includes(`${ltr("1,500 تومان")} / day`));
});

test("a seller's words cannot add markup to the listing page or reorder it", async () => {
  const body = await listingPageFor({ title: `<img src=x>${RLO}"Sofa"`, description: `Line 1</p><script>alert(1)</script>\r\n${RLO}Line 2\n\n\n\nLine 3`, priceLabel: "<b>Call</b>" });
  assert(body.includes("Line 1&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;\nLine 2\n\nLine 3</p>"));
  assert(body.includes('<h1><bdi>&lt;img src=x&gt;&quot;Sofa&quot;</bdi></h1>'));
  assert(!body.includes("<b>Call") && !body.includes("<img src=x") && !body.includes(RLO));
  assert.deepEqual([...body.matchAll(/<script[^>]*>/gu)].map(([script]) => script), ['<script src="/lang.js">', '<script src="/listing.js">']);
});

test("the listing's buttons lead to that listing: the app, or a store that hands its id to the app", async () => {
  const body = (await listingPageFor()).replaceAll("&amp;", "&");
  const publicId = compactUuid(LISTING_ID);
  const play = `https://play.google.com/store/apps/details?id=krd.hemu.app&referrer=${encodeURIComponent(`utm_source=hemu.krd&utm_medium=listing&utm_content=${publicId}`)}`;
  assert(body.includes(`<div data-for="android" data-play="${play}">`));
  assert(body.includes(`<a class="cta" href="intent://hemu.krd${LISTING_PATH}#Intent;scheme=https;package=krd.hemu.app;S.browser_fallback_url=${encodeURIComponent(play)};end">`));
  assert(body.includes('<a class="cta" href="https://apps.apple.com/app/id6805621903">'));
  assert(body.includes(`<meta name="apple-itunes-app" content="app-id=6805621903, app-argument=https://hemu.krd${LISTING_PATH}" />`));
  assert.equal(body.split(`href="${play}"`).length, 2, "the Google Play button of a computer");
});

const shopItem = (id, overrides = {}) => ({
  id, title: `Item ${id[0]}`, status: "active", price: 65, currency: "USD", sellerId: SELLER_ID,
  location: listing().location, cover: { cardUrl: `${CDN}/listing-media/${id}/full.jpg?width=600&height=600` }, ...overrides,
});
const uuid = (digit) => LISTING_ID.replace(/^./u, digit);
const shopFor = async (items, overrides = {}) =>
  (await request(fakeFetch({ [`/users/${SELLER_ID}`]: json(200, profile(overrides)), [SHOP_PATH]: json(200, { items }) }), PROFILE_PATH)).body;

test("a seller link shows the seller and their listings in the visitor's language", async () => {
  const fetchImpl = fakeFetch({
    "/users/by-username/rebaz.hewrami": json(200, profile()),
    [SHOP_PATH]: json(200, { items: [
      shopItem(uuid("1")),
      shopItem(uuid("2"), { cover: { cardUrl: "https://evil.example/x.jpg" }, price: undefined, location: null }),
      shopItem(uuid("3"), { status: "sold" }),
      shopItem(uuid("4"), { sellerId: LISTING_ID }),
    ] }),
  });
  const { body, headers } = await request(fetchImpl, "/rebaz.hewrami");
  assert.equal(headers["cache-control"], CACHE.found);
  assert.equal(title(body), "Rêbaz Hewramî on hemû");
  assert(body.includes("<h1><bdi>Rêbaz Hewramî</bdi></h1>") && body.includes('<bdi dir="ltr">@rebaz.hewrami</bdi>'));
  const expected = {
    ckb: ["ئەندام لە ساڵی ٢٠٢٦ەوە", "١٩ ڕیکلام · ٢ فرۆشراو", "هەولێر"],
    ku: ["Hewlêr · Ji 2026 ve endam e", "19 reklam · 2 firotî"],
    en: ["Hewlêr · Member since 2026", "19 listings · 2 sold", "Contact seller"],
    ar: ["عضو منذ ٢٠٢٦", "١٩ إعلانًا · ٢ مباعة"],
    tr: ["2026 yılından beri üye", "19 ilan · 2 satılan"],
    fa: ["عضو از ۲۰۲۶", "۱۹ آگهی · ۲ فروخته‌شده"],
  };
  assert.deepEqual(Object.keys(SELLER_WORDS), Object.keys(WORDS));
  for (const [language, texts] of Object.entries(expected)) {
    for (const text of texts) assert(visibleText(body, language).includes(text), `${language}: ${text}`);
  }
  assert.deepEqual([...body.matchAll(/<li><a href="([^"]+)"/gu)].map(([, href]) => href), ["1", "2"].map((digit) => `/listing/${compactUuid(uuid(digit))}`));
  assert(!body.includes("evil.example"));
  const play = encodeURIComponent(`utm_source=hemu.krd&utm_medium=profile&utm_content=${compactUuid(SELLER_ID)}`);
  assert(body.includes(`&amp;referrer=${play}">`));
  assert(body.includes('href="intent://hemu.krd/rebaz.hewrami#Intent;'));
  assert(body.includes("app-argument=https://hemu.krd/rebaz.hewrami"));
});

test("a seller with nothing to show leaves the parts out, and their words cannot add markup", async () => {
  const empty = await shopFor([], { username: null, avatarUrl: undefined, stats: { active: 0, sold: 0 }, location: undefined, joinedAt: undefined });
  assert(visibleText(empty, "en").includes(SELLER_WORDS.en.empty));
  assert(empty.includes('<span class="avatar" aria-hidden="true">R</span>'));
  for (const part of ['class="handle"', 'class="facts"', 'class="counts"', 'class="shop"', "undefined", "null", "NaN"]) {
    assert(!empty.slice(empty.indexOf("<body>")).includes(part), part);
  }
  const hostile = await shopFor([shopItem(uuid("1"), { title: `<img src=x>${RLO}`, priceLabel: "<b>x</b>" })], { name: `<script>alert(1)</script>${RLO}` });
  assert(!hostile.includes("<script>alert") && !hostile.includes("<img src=x") && !hostile.includes("<b>x") && !hostile.includes(RLO));
});

test("a sold listing gets the sold page under its sold card, even when the site's page cannot be read", async () => {
  for (const answer of [json(404, { code: "LISTING_SOLD" }), json(200, listing({ status: "sold" }))]) {
    const { body } = await request(fakeFetch({ [`/listings/${LISTING_ID}`]: answer }), LISTING_PATH);
    assert(body.includes(`>${WORDS.ckb.soldTitle}</span>`));
    assert(!body.includes("data-play") && !body.includes('class="photos"'));
    assert(title(body).startsWith("Sold"));
  }
  const withoutSite = (answer) => {
    const answers = fakeFetch({ [`/listings/${LISTING_ID}`]: answer });
    return request(async (url, init) => (String(url).endsWith("/index.html") ? new Response("", { status: 503 }) : answers(url, init)), LISTING_PATH);
  };
  assert.equal(title((await withoutSite(json(200, listing()))).body), `Toyota Corolla 2022, one owner · ${ltr("$18,500")}`);
  const sold = await withoutSite(json(404, { code: "LISTING_SOLD" }));
  assert(sold.body.includes(`>${WORDS.ckb.soldTitle}</span>`) && title(sold.body).startsWith("Sold"));
  const gone = await withoutSite(json(404, { code: "NOT_FOUND" }));
  assert(gone.body.includes(`>${WORDS.ckb.goneTitle}</span>`) && title(gone.body).startsWith("hemû"));
});

test("/listing.js keeps the intent link in a browser, with a way out, and avoids it in an app's web view", async () => {
  const script = await read("public/listing.js");
  const run = (os, userAgent) => {
    const button = { href: "intent://x", addEventListener: (type, fn) => { button[type] = fn; } };
    const timers = [];
    const document = {
      documentElement: { getAttribute: () => os }, visibilityState: "visible", addEventListener: () => {},
      querySelector: () => ({ getAttribute: () => "https://play.example", querySelector: () => button }),
    };
    const location = {};
    vm.runInNewContext(script, { document, location, navigator: { userAgent }, addEventListener: () => {}, clearTimeout: () => {}, setTimeout: (fn) => timers.push(fn) });
    return { button, document, location, timers };
  };
  const webView = run("android", "Mozilla/5.0 (Linux; Android 15; Pixel 10; wv) AppleWebKit/537.36 Instagram");
  assert.equal(webView.button.href, "https://play.example");
  const chrome = run("android", "Mozilla/5.0 (Linux; Android 15; Pixel 10) AppleWebKit/537.36 Chrome/140.0");
  assert.equal(chrome.button.href, "intent://x");
  assert.equal(chrome.timers.length, 0, "nothing happens before the tap");
  chrome.button.click();
  chrome.document.visibilityState = "hidden";
  chrome.timers[0]();
  assert.equal(chrome.location.href, undefined, "the app or Google Play opened");
  chrome.document.visibilityState = "visible";
  chrome.timers[0]();
  assert.equal(chrome.location.href, "https://play.example");
  assert.equal(run("ios", "Mozilla/5.0 (iPhone)").button.click, undefined);
});

test("not found in every backend serves the gone page with the not-found cache", async () => {
  const lines = [];
  const fetchImpl = fakeFetch({}, {});
  const res = await request(fetchImpl, LISTING_PATH, { backends: BOTH, log: (line) => lines.push(line) });
  assertGone(res.body);
  assert.equal(res.headers["cache-control"], CACHE.notFound);
  assert.equal(prodCalls(fetchImpl).length + stagingCalls(fetchImpl).length, 2);
  assert.deepEqual(JSON.parse(lines[0]), { preview: "listing", outcome: "notFound", id: LISTING_ID, backend: null });
});

test("sold in production is final: sold card, long cache, staging not called", async () => {
  const fetchImpl = fakeFetch({ [lookupPath]: json(200, listing()) }, { [lookupPath]: json(404, { code: "LISTING_SOLD" }) });
  const res = await request(fetchImpl, LISTING_PATH, { backends: BOTH });
  assert.equal(title(res.body), "Sold on hemû");
  assert.equal(res.headers["cache-control"], CACHE.found);
  assert.equal(stagingCalls(fetchImpl).length, 0);
  // Sold only in staging, after a clean production miss, is a sold card too.
  const later = await request(fakeFetch({ [lookupPath]: json(404, { code: "LISTING_SOLD" }) }), LISTING_PATH, { backends: BOTH });
  assert.equal(title(later.body), "Sold on hemû");
  assert.equal(later.headers["cache-control"], CACHE.found);
});

test("profiles and usernames: production first, the same username in both gives production", async () => {
  const both = fakeFetch(
    { "/users/by-username/rebaz.hewrami": json(200, profile({ name: "Staging Rebaz" })) },
    { "/users/by-username/rebaz.hewrami": json(200, profile({ name: "Production Rebaz" })), [SHOP_PATH]: json(200, { items: [] }) },
  );
  const res = await request(both, "/rebaz.hewrami", { backends: BOTH });
  assert.equal(title(res.body), "Production Rebaz on hemû");
  assert.equal(stagingCalls(both).length, 0);
  const onlyStaging = await request(fakeFetch({ "/users/by-username/rebaz.hewrami": json(200, profile()), [SHOP_PATH]: json(200, { items: [] }) }), "/rebaz.hewrami", { backends: BOTH });
  assert.equal(title(onlyStaging.body), "Rêbaz Hewramî on hemû");
  assert.equal(onlyStaging.headers["cache-control"], CACHE.found);
  const byId = await request(fakeFetch({ [`/users/${SELLER_ID}`]: json(200, profile()) }), `/u/${compactUuid(SELLER_ID)}`, { backends: BOTH });
  assert.equal(title(byId.body), "Rêbaz Hewramî on hemû");
});

test("each backend only accepts images from its own public storage", () => {
  const stagingImage = `${FILES}/a.jpg`;
  const prodImage = `${PROD_FILES}/a.jpg`;
  assert.equal(publicImageUrl(prodImage, PROD_API), prodImage);
  assert.equal(publicImageUrl(stagingImage, API), stagingImage);
  assert.equal(publicImageUrl(stagingImage, PROD_API), null);
  assert.equal(publicImageUrl(prodImage, API), null);
});

test("a production payload cannot carry a staging image into its card", async () => {
  const fetchImpl = fakeFetch({}, { [lookupPath]: json(200, listing()) });
  const res = await request(fetchImpl, LISTING_PATH, { backends: BOTH });
  assert.equal(tag(res.body, "og:image"), "https://hemu.krd/og.jpg");
});

test("HEMU_BACKENDS: ordered list, a single name, and startup failures", () => {
  assert.deepEqual(parseBackends("production,staging"), [BACKENDS.production, BACKENDS.staging]);
  assert.deepEqual(parseBackends(" staging , production "), [BACKENDS.staging, BACKENDS.production]);
  assert.deepEqual(parseBackends("production"), [BACKENDS.production]);
  assert.deepEqual(parseBackends(undefined), [BACKENDS.production, BACKENDS.staging]);
  for (const bad of ["", " ", "prod", "production,", ",staging", "production,production", "production,old", "https://evil.example", "toString", "__proto__"]) {
    assert.throws(() => parseBackends(bad), Error, JSON.stringify(bad));
  }
  assert.match(envText, /^HEMU_BACKENDS=production,staging$/mu);
});

test("two timing-out backends stay inside the time budget", async () => {
  const started = Date.now();
  const res = await request(fakeFetch({ [lookupPath]: never }, { [lookupPath]: never }), LISTING_PATH, { backends: BOTH });
  const elapsed = Date.now() - started;
  assert.equal(res.body, INDEX);
  assert.equal(res.headers["cache-control"], CACHE.error);
  assert(elapsed >= API_TIMEOUT_MS * 2 - 100 && elapsed < 5500, `${elapsed} ms`);
  // A seller costs one more call, to the backend that knows them: still under the function's 10 s.
  const sellerStarted = Date.now();
  const path = `/users/${SELLER_ID}`;
  const seller = await request(fakeFetch({ [path]: json(200, profile()), [SHOP_PATH]: never }, { [path]: never }), PROFILE_PATH, { backends: BOTH });
  assert.equal(title(seller.body), "Rêbaz Hewramî on hemû");
  assert(Date.now() - sellerStarted < 5500);
});

// --- Hosting routing -------------------------------------------------------

/** Firebase Hosting's order: exact static file first, then the first matching rewrite. */
function hostingTarget(config, files, path) {
  if (files.has(path) || files.has(`${path}/index.html`)) return "static";
  for (const rule of config.hosting.rewrites) {
    const matches = rule.regex
      ? new RegExp(rule.regex, "u").test(path)
      : new RegExp(`^${rule.source.replace(/[.+?^${}()|[\]\\]/gu, "\\$&").replace(/\*\*/gu, "\u0000").replace(/\*/gu, "[^/]*").replace(/\u0000/gu, ".*")}$`, "u").test(path);
    if (matches) return rule.run ? `run:${rule.run.serviceId}@${rule.run.region}` : rule.destination;
  }
  return 404;
}

async function publicFiles() {
  const files = new Set(["/share-fallback.html", "/assets/index-abc.js"]);
  const walk = async (dir, prefix) => {
    for (const entry of await readdir(new URL(`../${dir}`, import.meta.url), { withFileTypes: true })) {
      const path = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) await walk(`${dir}/${entry.name}`, path);
      else files.add(path);
    }
  };
  await walk("public", "");
  return files;
}

test("Hosting routes only the catalogue surface to Web, preserves previews and keeps site pages static", async () => {
  const config = JSON.parse(await read("firebase.json"));
  const files = await publicFiles();
  const fn = "run:sharepreview@europe-west1";
  const web = "run:hemu-web@europe-west1";
  const expected = {
    [LISTING_PATH]: fn,
    [`/listing/${LISTING_ID}`]: fn,
    [`/u/${compactUuid(SELLER_ID)}`]: fn,
    "/sitemap.xml": fn,
    "/catalog-click/intent/en/cars/toyota": fn,
    "/catalog-click/intent/en/cars/anything": 404,
    "/robots.txt": "static",
    "/ckb": fn,
    "/fr/home": 404,
    ...Object.fromEntries(["ckb", "ku", "en", "ar", "tr", "fa"].map((lang) => [`/${lang}/home`, web])),
    "/ckb/erbil/cars": web,
    "/en/erbil/cars/toyota": web,
    "/ku/erbil/houses": web,
    "/ar/erbil/apartments-for-rent": web,
    "/en/erbil/cars/other": 404,
    "/en/duhok/cars": web,
    "/en/duhok/houses": 404,
    "/en/sulaymaniyah/phones/apple": web,
    "/ar/erbil/cars/toyota/corolla": web,
    "/tr/erbil/phones/apple/iphone-15": web,
    "/en/erbil/phones/apple/iphone-15-pro": 404,
    "/fr/erbil/cars": 404,
    "/seller.one": fn,
    "/seller_one": fn,
    "/Botan": fn,
    "/listing/x": "/share-fallback.html",
    "/listing/a/b": "/share-fallback.html",
    "/u/x": "/share-fallback.html",
    "/signup": "/share-fallback.html",
    "/signup/verify": "/share-fallback.html",
    "/ab": "/share-fallback.html",
    "/__hemu_route_smoke_missing__": "/share-fallback.html",
    "/a/b/c": 404,
    "/": web,
    "/index.html": "/share-fallback.html",
    "/_next/static/chunks/abc-Def.js": web,
    "/_next/image": 404,
    "/wordmark.svg": web,
    "/hemu.svg": web,
    "/icon.png": web,
    "/manifest.webmanifest": web,
    "/api/public/categories": web,
    "/api/public/locations": web,
    "/api/public/listings": web,
    "/api/public/search/suggestions": web,
    [`/api/public/listings/${LISTING_ID}`]: web,
    [`/api/public/listings/${LISTING_ID}/similar`]: web,
    [`/api/public/listings/${LISTING_ID}/contact`]: 404,
    [`/api/public/users/${SELLER_ID}`]: web,
    [`/api/public/users/${SELLER_ID}/listings`]: web,
    "/api/public/users": 404,
    "/api/public/users/by-username/example": 404,
    "/api/public/users/invalid/listings": 404,
    [`/api/public/users/${SELLER_ID}/followers`]: 404,
    [`/api/public/users/${SELLER_ID}/contact`]: 404,
    [`/api/public/users/${SELLER_ID}/follow`]: 404,
    [`/api/public/users/${SELLER_ID}/report`]: 404,
    "/api/public/me": 404,
    "/api/public/chat/inbox": 404,
    "/api/otp": 404,
  };
  for (const [path, target] of Object.entries(expected)) assert.equal(hostingTarget(config, files, path), target, path);
  for (const path of ["/privacy", "/terms", "/data-deletion", "/support", "/404.html", "/og.jpg", "/favicon.png", "/lang.js", "/legal.css", "/share-fallback.html", "/.well-known/apple-app-site-association", "/.well-known/assetlinks.json", "/assets/index-abc.js", "/auth/captcha/sitekeys.json", "/auth/captcha", "/auth/callback"]) {
    assert.equal(hostingTarget(config, files, path), "static", path);
  }
  // Every rewrite to the function is a tight regex, and the catch-all stays last.
  const runs = config.hosting.rewrites.filter((rule) => rule.run);
  assert.equal(runs.length, 7);
  assert.equal(runs.filter((rule) => rule.run.serviceId === "sharepreview").length, 4);
  assert.equal(runs.filter((rule) => rule.run.serviceId === "hemu-web").length, 3);
  for (const rule of runs) assert(rule.regex?.startsWith("^/") && rule.regex.endsWith("$"), rule.regex);
  assert.deepEqual(config.hosting.rewrites.at(-1), { source: "/*", destination: "/share-fallback.html" });
  assert.equal(config.functions[0].source, "functions");
  assert.equal(config.functions[0].runtime, "nodejs22");
});

test("every top-level site name that looks like a username is reserved in the function too", async () => {
  const shape = /^[A-Za-z0-9][A-Za-z0-9._]{1,18}[A-Za-z0-9]$/u;
  const names = (await readdir(new URL("../public", import.meta.url))).concat(["index.html", "assets", "signup"]);
  for (const name of names) if (shape.test(name)) assert(RESERVED_USERNAMES.has(name.toLowerCase()), name);
  const config = JSON.parse(await read("firebase.json"));
  assert.equal(config.hosting.rewrites.find((rule) => rule.run && new RegExp(rule.regex, "u").test("/seller.one")).regex, shape.source.replace(/^\^/u, "^/"));
});

test("association files are untouched by the preview routes", async () => {
  const aasa = JSON.parse(await read("public/.well-known/apple-app-site-association"));
  const ids = aasa.applinks.details[0].appIDs;
  assert.deepEqual(ids, ["H4AD8Y6PQ2.krd.hemu.app", "H4AD8Y6PQ2.krd.hemu.app.staging"]);
  const links = JSON.parse(await read("public/.well-known/assetlinks.json"));
  assert(links.some((entry) => entry.target?.package_name === "krd.hemu.app"));
});


test("catalogue homes and local collections keep their server nonce and static pages retain their CSP", async () => {
  const { hosting } = JSON.parse(await read("firebase.json"));
  const rules = hosting.headers.filter((rule) => rule.headers.some(({ key }) => key === "Content-Security-Policy"));
  const protectedByHosting = (path) => rules.some((rule) =>
    rule.regex ? new RegExp(rule.regex, "u").test(path) : matchesGlob(path, rule.source),
  );
  const pages = hosting.rewrites.find((rule) => rule.regex && new RegExp(rule.regex, "u").test("/"));
  const headerIndex = hosting.headers.findIndex((rule) => rule.regex === pages.regex);
  assert(headerIndex > hosting.headers.findIndex((rule) => rule.source === "**"));
  const headers = Object.fromEntries(hosting.headers[headerIndex].headers.map(({ key, value }) => [key, value]));
  assert.equal(headers["Cache-Control"], "private, no-store");
  assert.equal(headers["Referrer-Policy"], "no-referrer");
  assert.equal(headers["Permissions-Policy"], "camera=(), microphone=(), geolocation=(self)");
  const route = new RegExp(pages.regex, "u");
  const paths = ["ckb", "ku", "en", "ar", "tr", "fa"].flatMap((lang) =>
    ["home", ...collections.keys()].map((key) => `/${lang}/${key}`),
  );
  for (const path of ["/", ...paths]) {
    assert(route.test(path), path);
    assert.equal(protectedByHosting(path), false, path);
  }
  for (const path of [...await publicFiles(), "/index.html", "/signup", "/signup/home", "/en/home.html", "/support", "/app", "/terms", "/privacy", "/auth/callback"]) {
    assert(protectedByHosting(path), path);
  }
});
