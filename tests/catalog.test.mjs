import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { collections } from "../functions/collections.mjs";
import { createHandler } from "../functions/handler.mjs";
import { BACKENDS, compactUuid } from "../functions/preview.mjs";

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");
const { hosting } = JSON.parse(await read("firebase.json"));
const url = "/en/erbil/cars";
const both = [BACKENDS.staging, BACKENDS.production];

function car(i) {
  return {
    id: `10000000-1000-4000-8000-${String(i).padStart(12, "0")}`,
    sellerId: `private-seller-${i % 3}`, title: `Car ${i}`, status: "active", category: "vehicles",
    createdAt: `2025-01-0${i % 2 + 1}T17:00:00Z`, expiresAt: "2099-01-01T00:00:00Z",
    location: i % 2 ? { id: "1" } : { id: "43", parentCity: { id: "1" } },
    summaryAttrs: [{ key: "make", value: "toyota" }, { key: "year", value: 2020 }],
    cover: { cardUrl: `https://media.hemu.krd/listing-media/${i}.jpg?width=480&height=360` },
    price: 12345, currency: "USD", priceUsd: 12345,
  };
}
const stock = Array.from({ length: 10 }, (_, i) => car(i));
const json = (items, nextCursor = null) => Response.json({ items, nextCursor });

function client(answer, backends = both) {
  const calls = [];
  const logs = [];
  const handle = createHandler({
    backends, log: (msg) => logs.push(JSON.parse(msg)),
    indexSource: async () => { throw new Error("No landing fallback"); },
    fetchImpl: async (target, options) => {
      const uri = new URL(target);
      calls.push({ uri, options });
      return answer(uri.searchParams);
    },
  });
  const get = async (path, method = "GET") => {
    const headers = {};
    const res = {
      headers,
      setHeader: (k, v) => { headers[k] = v; },
      end(bytes) { this.body = bytes?.toString() ?? ""; },
    };
    await handle({ method, url: path }, res);
    return res;
  };
  return { calls, logs, get };
}

test("Hosting cannot replace sitemap freshness or click privacy with the five-minute site default", async () => {
  const { get } = client(() => json(stock));
  const siteRule = hosting.headers.findIndex((rule) => rule.source === "**");
  for (const [source, path] of [["/sitemap.xml", "/sitemap.xml"], ["/catalog-click/**", "/catalog-click/listing/en/cars"]]) {
    const index = hosting.headers.findIndex((rule) => rule.source === source);
    assert(index > siteRule, source);
    const cache = hosting.headers[index].headers.find(({ key }) => key === "Cache-Control");
    const page = await get(path, "HEAD");
    assert.equal(cache.value, page.headers["Cache-Control"]);
    assert.equal(cache.value, source === "/catalog-click/**" ? "no-store" : "public, max-age=30, s-maxage=60");
  }
});

test("the legacy renderer shares production reads across six languages with a strict local catalog CSP", async () => {
  const expectedPolicy = "default-src 'self'; connect-src 'self'; img-src 'self' data: https://media.hemu.krd https://spfwebddkaxvqslyxvln.supabase.co; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
  const { get, calls, logs } = client((query) => query.has("cursor") ? json(stock.slice(1), "second_page") : json([stock[0]], "after_first"));
  const langs = ["ckb", "ku", "en", "ar", "tr", "fa"];
  const pages = await Promise.all(langs.map((lang) => get(`/${lang}/erbil/cars?locationId=99&attr.make=kia`)));
  for (const [i, page] of pages.entries()) {
    const lang = langs[i];
    assert.equal(page.statusCode, 200);
    assert.equal(page.headers["X-Robots-Tag"], "index, follow, noimageindex");
    assert.equal(page.headers["Content-Security-Policy"], expectedPolicy);
    assert.equal(page.headers["Cache-Control"], "public, max-age=30, s-maxage=60");
    assert(!page.headers["Content-Security-Policy"].includes(new URL(BACKENDS.staging.apiUrl).host));
    assert(page.body.includes(`<html lang="${lang}" dir="${["ckb", "ar", "fa"].includes(lang) ? "rtl" : "ltr"}">`));
    assert(page.body.includes(`<a href="/${lang}/home" aria-label="hemû`));
    assert(page.body.includes(`rel="canonical" href="https://hemu.krd/${lang}/erbil/cars"`));
    for (const tag of ["ku-Arab", "ku-Latn", "en", "ar", "tr", "fa", "x-default"]) {
      assert(page.body.includes(`rel="alternate" hreflang="${tag}"`));
    }
    assert.equal(page.body.match(/href="\/listing\//gu).length, 10);
    assert(page.body.includes(`href="/listing/${compactUuid(stock[0].id)}"`));
    assert(page.body.includes('class="grid" data-nosnippet'));
    assert(!/private-seller|locationId|attr\.make|after_first/u.test(page.body));
  }
  assert(pages[0].body.includes("$١٢٬٣٤٥") && pages[0].body.includes("Toyota ٢٠٢٠"));
  assert(pages[2].body.includes("Erbil (Hewler)") && pages[2].body.includes("$12,345"));
  assert.equal(calls.length, 2);
  assert.deepEqual(logs, []);
  for (const { uri, options } of calls) {
    assert.equal(uri.origin + uri.pathname, BACKENDS.production.apiUrl + "/listings");
    assert.equal(options.headers["x-region"], "eu-central-1");
    assert.equal(options.redirect, "error");
    assert(!options.headers.Authorization);
    assert.equal(uri.searchParams.get("category"), "vehicles");
    assert.equal(uri.searchParams.get("locationId"), "1");
    assert.equal(uri.searchParams.get("attr.subtype"), "car");
    assert(!uri.searchParams.has("attr.make"));
    assert.equal(uri.searchParams.get("sort"), "recent");
    assert.equal(uri.searchParams.get("total"), "false");
  }
  assert.equal(calls[0].uri.searchParams.get("limit"), "1");
  assert.equal(calls[1].uri.searchParams.get("cursor"), "after_first");
  assert.equal(calls[1].uri.searchParams.get("limit"), "47");
  const head = await get(url, "HEAD");
  assert.equal(head.body, "");
  assert.equal(head.headers["Content-Length"], String(Buffer.byteLength(pages[2].body)));
  const next = await get(`${url}?cursor=second_page`);
  assert.equal(next.headers["X-Robots-Tag"], "noindex, follow, noimageindex");
  assert(!next.body.includes('rel="canonical"') && !next.body.includes('rel="next'));
  assert.equal(calls.at(-1).uri.searchParams.get("cursor"), "second_page");
});

test("stock, independent sellers and distinct Erbil publication days all gate indexing", async () => {
  const sparse = [
    [], stock.slice(0, 9), [...stock.slice(0, 9), stock[0]],
    stock.map((item, i) => ({ ...item, sellerId: String(i % 2) })),
    stock.map((item, i) => ({ ...item, createdAt: i % 2 ? "2025-01-01T23:45:00Z" : "2025-01-02T03:00:00Z" })),
  ];
  for (const items of sparse) {
    const page = await client(() => json(items)).get(url);
    assert.equal(page.statusCode, 200);
    assert.match(page.headers["X-Robots-Tag"], /^noindex,/u);
    assert.match(page.body, /name="robots" content="noindex,/u);
    if (!items.length) assert(page.body.includes("No listings"));
  }
});

test("a removed, unsafe, expired, wrong-city or miscategorized card cannot pass the indexing threshold", async () => {
  const rejected = [
    { status: "sold" }, { status: "hidden" }, { expiresAt: "2020-01-01" }, { id: "../bad" },
    { category: "property" }, { location: { id: "2" } }, { location: { id: "4", parentCity: { id: "2" } } },
    { title: "Phone ٠٧٥٠ ١٢٣ ٤٥٦٧" }, { title: "hello@example.com" }, { title: "Call +۹۶۴ ۷۵۰ ۱۲۳ ۴۵۶۷" },
    { cover: { cardUrl: "https://evil.example/listing-media/a" } },
    { cover: { cardUrl: "https://media.hemu.krd/listing-media/photo?custom=1" } },
    { cover: { cardUrl: "https://media.hemu.krd/avatars/photo" } },
    { cover: { cardUrl: BACKENDS.staging.apiUrl.replace("/functions/v1/api", "/storage/v1/object/public/listing-media/a") } },
    { summaryAttrs: [{ key: "subtype", value: "motorcycle" }] }, { priceUsd: 2 }, { priceUsd: 2000000000 },
  ];
  const good = { ...car(30), title: '<script> "Deal" & more', priceLabel: "private-label",
    cover: { cardUrl: "https://spfwebddkaxvqslyxvln.supabase.co/storage/v1/render/image/public/listing-media/photo?width=42" } };
  const page = await client(() => json([good, ...rejected.map((patch, i) => ({ ...car(i), ...patch }))])).get(url);
  assert.equal(page.body.match(/href="\/listing\//gu).length, 1);
  assert(page.body.includes("&lt;script&gt; &quot;Deal&quot; &amp; more"));
  assert(page.body.includes("/object/public/listing-media/photo"));
  assert(!/private-label|render\/image|<script>|evil\.example/u.test(page.body));
  assert.match(page.headers["X-Robots-Tag"], /^noindex,/u);
});

test("sitemap includes only qualified combinations and their languages, never shares or rental shortages", async () => {
  const { get, calls } = client((q) => {
    if (q.get("locationId") !== "1" || q.get("category") === "electronics") return json([]);
    if (q.get("category") === "vehicles") return json(stock);
    return json(stock.slice(0, q.get("attr.listingType") === "for_sale" ? 10 : 6).map((item) => ({
      ...item, category: "property", summaryAttrs: [
        { key: "propertyType", value: q.get("attr.propertyType") }, { key: "listingType", value: q.get("attr.listingType") },
        { key: "area", value: 125 },
      ],
    })));
  });
  const map = await get("/sitemap.xml");
  assert.equal(map.headers["Content-Type"], "application/xml; charset=utf-8");
  assert.equal(map.body.match(/<loc>/gu).length, 25);
  assert(map.body.includes("<loc>https://hemu.krd/</loc>"));
  for (const lang of ["ckb", "ku", "en", "ar", "tr", "fa"]) {
    assert(map.body.includes(`<loc>https://hemu.krd/${lang}/home</loc>`));
  }
  assert(map.body.includes("<loc>https://hemu.krd/ckb/erbil/cars/toyota</loc>"));
  assert(map.body.includes("<loc>https://hemu.krd/ar/erbil/houses</loc>"));
  assert(!/apartments|kia|hyundai|\/listing\/|\/u\/|cursor|seller/iu.test(map.body));
  const result = await get("/en/erbil/apartments-for-rent");
  assert(result.body.includes("125 m²"));
  assert(!result.body.includes("/ month"));
  assert.match(result.headers["X-Robots-Tag"], /^noindex,/u);
  const propertyQueries = calls.filter(({ uri }) => uri.searchParams.get("category") === "property" && uri.searchParams.get("locationId") === "1")
    .map(({ uri }) => [uri.searchParams.get("attr.propertyType"), uri.searchParams.get("attr.listingType")]);
  assert.deepEqual(propertyQueries, [["house", "for_sale"], ["apartment", "for_rent"]]);
  assert.equal(calls.length, collections.size);
  assert.equal(await read("public/robots.txt"), "User-agent: *\nAllow: /\nSitemap: https://hemu.krd/sitemap.xml\n");
});

test("errors fail closed without a staging or homepage fallback, invalid cursors stay local", async () => {
  for (const answer of [() => { throw new Error("offline"); }, () => new Response(null, { status: 404 }),
    () => Response.json({}), () => json(stock, "bad/url")]) {
    const { get, calls } = client(answer);
    for (const path of [url, "/sitemap.xml"]) {
      const page = await get(path);
      assert.equal(page.statusCode, 503);
      assert.equal(page.headers["Cache-Control"], "no-store");
      assert(!page.body.includes("<urlset"));
    }
    assert(calls.every(({ uri }) => uri.href.startsWith(BACKENDS.production.apiUrl)));
  }
  const { get, calls } = client(() => json(stock), [BACKENDS.staging]);
  assert.equal((await get(url)).statusCode, 503);
  assert.equal((await get(url + "?cursor=abc%26limit=1000")).statusCode, 404);
  assert.equal((await get(url + "/invalid")).statusCode, 404);
  assert.equal(calls.length, 0);
});

test("catalog clicks count only a fixed action, language and section, without passing a referrer or ids", async () => {
  const script = await read("public/listing.js");
  const { get, logs, calls } = client(() => json(stock));
  for (const [path, referrer, protocol, expected] of [
    [url + "?cursor=secret", "", "https:", "listing"],
    ["/listing/id", "https://hemu.krd/en/erbil/cars?cursor=secret", "intent:", "intent"],
    ["/listing/id", "https://hemu.krd/en/erbil/cars", "https:", "store"],
    ["/listing/id", "https://other.example/en/erbil/cars", "https:", null],
    ["/listing/id", "https://hemu.krd/seller", "https:", null],
  ]) {
    let click;
    const sent = [];
    const document = { referrer, querySelector: () => null, addEventListener: (_, listener) => { click = listener; } };
    vm.runInNewContext(script, { document, location: new URL(path, "https://hemu.krd"), URL, fetch: async (...args) => sent.push(args) });
    click?.({ target: { closest: () => ({ protocol }) }, isTrusted: true });
    assert.equal(sent.length, expected ? 1 : 0);
    if (!expected) continue;
    const [[endpoint, options]] = sent;
    assert.equal(endpoint, `/catalog-click/${expected}/en/cars`);
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    const result = await get(endpoint, options.method);
    assert.equal(result.statusCode, 204);
    assert.equal(result.headers["Cache-Control"], "no-store");
    assert.deepEqual(logs.at(-1), { catalogClick: expected, lang: "en", slug: "cars" });
  }
  for (const invalid of ["/catalog-click/intent/en/cars?x=test", "/catalog-click/id/en/cars", "/catalog-click/intent/en/cars/bad"]) {
    assert.equal((await get(invalid, "HEAD")).statusCode, 404);
  }
  assert.equal(calls.length, 0);
  assert.equal(logs.length, 3);
});

test("every allowed collection works in every language and uses an anonymous, routable click counter", async () => {
  const script = await read("public/listing.js");
  const rule = hosting.rewrites.find((item) => item.regex?.includes("catalog-click"));
  assert.equal(rule.run.serviceId, "sharepreview");
  const route = new RegExp(rule.regex, "u");
  const web = hosting.rewrites.find((item) => item.regex?.includes("erbil"));
  assert.equal(web.run.serviceId, "hemu-web");
  const catalog = new RegExp(web.regex, "u");
  const { get, calls, logs } = client(() => json([]));
  for (const [key, { city, slug, filters }] of collections) {
    const section = city === "erbil" ? slug : key;
    for (const lang of ["ckb", "ku", "en", "ar", "tr", "fa"]) {
      const path = `/${lang}/${key}`;
      assert(catalog.test(path), path);
      assert(!route.test(path), path);
      for (const action of ["listing", "intent", "store"]) {
        const clickPath = `/catalog-click/${action}/${lang}/${section}`;
        assert(route.test(clickPath), clickPath);
        assert(!catalog.test(clickPath), clickPath);
      }
      const page = await get(path);
      assert.equal(page.statusCode, 200);
      assert(!page.body.includes("undefined"), path);
      assert(page.body.includes(`rel="canonical" href="https://hemu.krd${path}"`));
      assert.equal(page.body.match(/rel="alternate"/gu).length, 7);
      assert.match(page.headers["X-Robots-Tag"], /^noindex/u);
      for (const [, target] of page.body.matchAll(/href="\/[a-z]+\/([^"?]+)"/gu)) {
        assert(target === "home" || collections.has(target), target);
      }
    }
    const query = calls.at(-1).uri.searchParams;
    assert.equal(query.get("locationId"), filters.locationId);
    assert.equal(query.get("q"), filters.model ?? null);
    assert(!query.has("attr.model"));
    let click;
    const sent = [];
    const document = { querySelector: () => null, addEventListener: (_, listener) => { click = listener; } };
    vm.runInNewContext(script, {
      document, location: new URL(`https://hemu.krd/en/${key}?cursor=redacted`), URL, fetch: async (target) => sent.push(target),
    });
    click({ target: { closest: () => ({}) }, isTrusted: true });
    assert.deepEqual(sent, [`/catalog-click/listing/en/${section}`]);
    assert(route.test(sent[0]), sent[0]);
    assert.equal((await get(sent[0], "HEAD")).statusCode, 204);
    assert.deepEqual(logs.at(-1), { catalogClick: "listing", lang: "en", slug: section });
  }
  assert.equal(calls.length, collections.size);
  for (const path of ["/en/duhok/houses", "/en/sulaymaniyah/cars/ford", "/en/erbil/cars/kia/corolla", "/en/erbil/phones/other"]) {
    assert(!route.test(path));
    assert(!catalog.test(path));
    assert.equal((await get(path)).statusCode, 404);
  }
  assert.equal(calls.length, collections.size);
});

test("a nearby city, a related model or an accessory cannot qualify a page", async () => {
  const set = (item, attrs) => ({ ...item, summaryAttrs: Object.entries(attrs).map(([key, value]) => ({ key, value })) });
  const iphone = (i) => set({ ...car(i), category: "electronics" }, { brand: "apple", type: "phone", model: "iPhone 15" });
  const phones = Array.from({ length: 9 }, (_, i) => iphone(i));
  for (const patch of [{ model: "iPhone 15 Pro" }, { model: "iPhone 16" }, { model: "" }, { type: "tablet" }, { brand: "other" }]) {
    const near = set(iphone(10), { brand: "apple", type: "phone", model: "iPhone 15", ...patch });
    const { get, calls } = client(() => json([...phones, near]));
    const page = await get("/en/erbil/phones/apple/iphone-15?locationId=3&attr.type=accessory");
    assert.equal(page.body.match(/href="\/listing\//gu).length, 9);
    assert.match(page.headers["X-Robots-Tag"], /^noindex/u);
    const q = calls[0].uri.searchParams;
    assert.equal(q.get("locationId"), "1");
    assert.equal(q.get("attr.type"), "phone");
    assert.equal(q.get("attr.brand"), "apple");
    assert.equal(q.get("q"), "iPhone 15");
  }
  const toyotas = stock.map((item, i) => set(item, { make: "toyota", model: i % 2 ? "Land Cruiser" : "landcruiser" }));
  const { get } = client(() => json([...toyotas, set(car(11), { make: "toyota", model: "Land Cruiser Prado" })]));
  const page = await get("/en/erbil/cars/toyota/land-cruiser");
  assert.equal(page.body.match(/href="\/listing\//gu).length, 10);
  assert.match(page.headers["X-Robots-Tag"], /^index,/u);
  const local = stock.map((item, i) => ({ ...item, location: i % 2 ? { id: "2" } : { id: "71", parentCity: { id: "2" } } }));
  const city = client(() => json([...local, car(11)]));
  const result = await city.get("/en/sulaymaniyah/cars");
  assert.equal(result.body.match(/href="\/listing\//gu).length, 10);
  assert.match(result.headers["X-Robots-Tag"], /^index,/u);
  assert(result.body.includes('href="/en/duhok/cars"'));
  assert(result.body.includes('href="/en/sulaymaniyah/phones"'));
  assert(result.body.includes("Cars for sale in Sulaymaniyah"));
  assert.equal(city.calls[0].uri.searchParams.get("locationId"), "2");
  const outside = await city.get("/en/duhok/cars");
  assert(!outside.body.includes('href="/listing/'));
  assert.match(outside.headers["X-Robots-Tag"], /^noindex/u);
  assert.equal(city.calls[1].uri.searchParams.get("locationId"), "3");
});
