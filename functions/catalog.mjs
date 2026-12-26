// Public city collections. Only these routes and filters can reach the API.
// A listing or profile link still uses the separate sharing rules.
import { BACKENDS, cleanText, compactUuid, fetchPublic, publicImageUrl, SECURITY_HEADERS, SITE_ORIGIN, truncate } from "./preview.mjs";
import { catalogPage, languages } from "./catalog-page.mjs";
import { collections } from "./collections.mjs";

const production = BACKENDS.production;
const csp = SECURITY_HEADERS["Content-Security-Policy"].replace(
  "img-src 'self' data:",
  `img-src 'self' data: https://media.hemu.krd ${new URL(production.apiUrl).origin}`,
);
const xml = { "Content-Type": "application/xml; charset=utf-8" };
const cache = "public, max-age=30, s-maxage=60";
const cursorPattern = /^[A-Za-z0-9_-]{4,2048}$/u;

function queryFor(filters, cursor) {
  const { locationId, category, model, ...attributes } = filters;
  const query = new URLSearchParams({ locationId, category, sort: "recent", limit: cursor ? "47" : "1", total: "false" });
  for (const [key, value] of Object.entries(attributes)) query.set(`attr.${key}`, value);
  if (model) query.set("q", model);
  if (cursor) query.set("cursor", cursor);
  return `/listings?${query}`;
}

// Do not copy contact details from free text into search results.
function safeText(value) {
  const text = cleanText(value).normalize("NFKC");
  if (/@|https?:|www\.|wa\.me|t\.me\/|(?:\p{Nd}[\s().+\-\/\u200B-\u200F]*){8}/iu.test(text)) return "";
  return truncate(text, 80);
}

function cardPhoto(value) {
  const safe = publicImageUrl(value, production.apiUrl);
  if (!safe) return null;
  const url = new URL(safe);
  if (!/^\/(?:storage\/v1\/object\/public\/)?listing-media\//u.test(url.pathname) || url.hash) return null;
  for (const [key, number] of url.searchParams) {
    if (!["width", "height", "quality"].includes(key) || !/^\d{1,4}$/u.test(number)) return null;
  }
  return safe;
}

function attributeName(value) {
  const name = safeText(value).replace(/_/gu, " ");
  if (!name || name === "other") return "";
  if (["bmw", "gmc", "byd", "mg", "vw", "jmc"].includes(name)) return name.toUpperCase();
  return name.replace(/\b[a-z]/gu, (letter) => letter.toUpperCase());
}

// Normalize only separators and case. A different trim or model number stays distinct.
const modelKey = (value) => cleanText(value).toLowerCase().replace(/[ _-]/gu, "");

function select(items, filters, now) {
  const cards = new Map();
  const sellers = new Set();
  const days = new Set();
  for (const item of items) {
    if (item?.status !== "active" || item.category !== filters.category || !(Date.parse(item.expiresAt) > now)) continue;
    const location = item.location;
    if ((location?.parentCity ?? location)?.id !== filters.locationId) continue;
    const id = typeof item.id === "string" && compactUuid(item.id);
    if (!id || cards.has(id)) continue;
    const attrs = new Map(Array.isArray(item.summaryAttrs) ? item.summaryAttrs.map((a) => [a?.key, a?.value]) : []);
    if (filters.make && cleanText(attrs.get("make")).toLowerCase() !== filters.make) continue;
    if (filters.brand && cleanText(attrs.get("brand")).toLowerCase() !== filters.brand) continue;
    if (filters.type && attrs.has("type") && attrs.get("type") !== filters.type) continue;
    if (filters.model && modelKey(attrs.get("model")) !== modelKey(filters.model)) continue;
    if (filters.propertyType && (attrs.get("propertyType") !== filters.propertyType || attrs.get("listingType") !== filters.listingType)) continue;
    if (filters.subtype && attrs.has("subtype") && attrs.get("subtype") !== filters.subtype) continue;
    const photo = cardPhoto(item.cover?.cardUrl);
    const title = safeText(item.title);
    if (!title || !photo) continue;

    const year = attrs.get("year");
    const area = attrs.get("area");
    const model = attributeName(attrs.get("model"));
    // Limit obvious accessories and currency mistakes in the car collection.
    // Display the original amount, never a converted or inferred price.
    if (filters.subtype === "car" && item.priceUsd > 0 && (item.priceUsd < 100 || item.priceUsd > 1000000)) continue;
    const detail = filters.category !== "property"
      ? [attributeName(attrs.get("make") ?? attrs.get("brand")), model !== String(year) && model, Number.isInteger(year) && year].filter(Boolean).join(" ")
      : Number.isFinite(area) && area > 0 ? `${area} m²` : "";
    const price = item.priceLabel ? null : item.price;
    cards.set(id, { id, title, photo, detail, price, currency: item.currency, priceUnit: item.priceUnit });
    const seller = cleanText(item.sellerId);
    if (seller) sellers.add(seller);
    const created = Date.parse(item.createdAt);
    // Publication days in Erbil (UTC+3) are a supply proxy, not a history of availability.
    if (created <= now) days.add(Math.floor((created + 3 * 3600000) / 86400000));
  }
  return { cards: [...cards.values()], eligible: cards.size >= 10 && sellers.size >= 3 && days.size >= 2 };
}

async function load(slug, cursor, fetchImpl) {
  const { filters } = collections.get(slug);
  // Attribute-filtered first pages are logged as buyer searches. Start at the
  // public one-item count probe, then follow its cursor to keep crawls out of demand metrics.
  const read = async (position) => {
    const { status, body } = await fetchPublic(production, queryFor(filters, position), fetchImpl);
    return status === "ok" && Array.isArray(body?.items) ? body : null;
  };
  const first = await read(cursor);
  if (!first) return null;
  let body = first;
  if (!cursor && first.nextCursor != null) {
    if (typeof first.nextCursor !== "string" || !cursorPattern.test(first.nextCursor)) return null;
    body = await read(first.nextCursor);
    if (!body) return null;
  }
  const items = body === first ? body.items : [...first.items, ...body.items];
  const next = body.nextCursor;
  const more = typeof next === "string" && cursorPattern.test(next) && next !== cursor ? next : null;
  return { ...select(items, filters, Date.now()), more };
}

function sitemap(slugs) {
  const urls = [
    "/",
    ...languages.map((lang) => `/${lang}/home`),
    ...slugs.flatMap((slug) => languages.map((lang) => `/${lang}/${slug}`)),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((path) => `  <url><loc>${SITE_ORIGIN}${path}</loc></url>`).join("\n")}
</urlset>
`;
}

export function createCatalog(fetchImpl, backends, log) {
  // One first-page entry per fixed collection, shared across languages and sitemap requests.
  const recent = new Map();
  function read(slug, cursor) {
    if (!backends.includes(production)) return null;
    if (cursor) return load(slug, cursor, fetchImpl);
    const hit = recent.get(slug);
    if (hit && hit.until > Date.now()) return hit.result;
    const result = load(slug, null, fetchImpl);
    recent.set(slug, { result, until: Date.now() + 30000 });
    return result;
  }

  return async function catalog(url, send, method) {
    if (url.pathname.startsWith("/catalog-click/")) {
      const [, , action, lang, ...parts] = url.pathname.split("/");
      // Existing Erbil counters retain their original paths and dimensions.
      const slug = parts.join("/");
      const key = /^(duhok|sulaymaniyah)\//u.test(slug) ? slug : `erbil/${slug}`;
      if (method !== "HEAD" || url.search || !["listing", "intent", "store"].includes(action) ||
          !languages.includes(lang) || !collections.has(key)) {
        return send(404, "no-store", "");
      }
      log(JSON.stringify({ catalogClick: action, lang, slug }));
      return send(204, "no-store", "");
    }
    if (url.pathname === "/sitemap.xml") {
      const slugs = [...collections.keys()];
      // Keep at most six simultaneous API reads on a cold sitemap.
      const eligible = [];
      for (let i = 0; i < slugs.length; i += 6) {
        const batch = slugs.slice(i, i + 6);
        const pages = await Promise.all(batch.map((slug) => read(slug)));
        if (pages.includes(null)) return send(503, "no-store", "", { "Retry-After": "60" });
        eligible.push(...batch.filter((_, n) => pages[n].eligible));
      }
      return send(200, cache, sitemap(eligible), xml);
    }
    const [, lang, ...parts] = url.pathname.split("/");
    const slug = parts.join("/");
    const cursor = url.searchParams.get("cursor");
    if (!languages.includes(lang) || !collections.has(slug) || (cursor !== null && !cursorPattern.test(cursor))) {
      return send(404, "no-store", "", { "X-Robots-Tag": "noindex" });
    }
    const data = await read(slug, cursor);
    const robots = data?.eligible && !cursor ? "index, follow, noimageindex" : "noindex, follow, noimageindex";
    const headers = { "Content-Security-Policy": csp, "X-Robots-Tag": robots };
    if (!data) headers["Retry-After"] = "60";
    const html = catalogPage({ lang, collection: collections.get(slug), data, cursor, robots });
    return send(data ? 200 : 503, data ? cache : "no-store", html, headers);
  };
}
