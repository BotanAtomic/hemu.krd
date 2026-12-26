// Shared links, the public catalog and its sitemap. See docs/share-previews.md.
import { createCatalog } from "./catalog.mjs";
import { goneListingPage, LISTING_HEADERS, listingPage } from "./listing-page.mjs";
import {
  applyCard,
  BACKENDS,
  CACHE,
  createIndexSource,
  renderTags,
  resolveCard,
  routeFor,
  SECURITY_HEADERS,
  siteTags,
  UNAVAILABLE_PAGE,
} from "./preview.mjs";
import { sellerPage } from "./seller-page.mjs";

/**
 * The request handler (Node http / Express-compatible). Only GET and HEAD;
 * catalog requests also accept an opaque cursor and can return a retryable
 * error. Shared links keep their original fallback. No cookies.
 */
export function createHandler({ backends, fetchImpl = fetch, indexSource = createIndexSource(fetchImpl), log = console.log } = {}) {
  const known = Object.values(BACKENDS);
  if (!Array.isArray(backends) || backends.length === 0 || !backends.every((backend) => known.includes(backend))) {
    throw new Error("unknown backend");
  }
  const hidden = { "X-Robots-Tag": "noindex, follow" };
  const catalog = createCatalog(fetchImpl, backends, log);
  return async function handle(req, res) {
    const send = (status, cacheControl, body, extra = {}) => {
      res.statusCode = status;
      const headers = { ...SECURITY_HEADERS, "Content-Type": "text/html; charset=utf-8", ...extra };
      for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
      res.setHeader("Cache-Control", cacheControl);
      const bytes = Buffer.from(body, "utf8");
      res.setHeader("Content-Length", String(bytes.byteLength));
      res.end(req.method === "HEAD" ? undefined : bytes);
    };
    try {
      if (req.method !== "GET" && req.method !== "HEAD") {
        send(405, "no-store", "", { Allow: "GET, HEAD" });
        return;
      }
      let url;
      try {
        url = new URL(req.originalUrl ?? req.url ?? "/", "https://hemu.krd");
      } catch {
        // Unparseable: no route.
      }
      const path = url?.pathname ?? "/";
      if (path === "/sitemap.xml" || path.startsWith("/catalog-click/") || /^\/[^/]+\/(?:erbil|duhok|sulaymaniyah)\//u.test(path)) {
        try {
          await catalog(url, send, req.method);
        } catch {
          send(503, "no-store", "", { "Retry-After": "60", "X-Robots-Tag": "noindex" });
        }
        return;
      }
      const forwarded = String(req.headers?.["x-forwarded-host"] ?? "").split(",")[0].trim().toLowerCase();
      const route = routeFor(path);
      const [html, resolved] = await Promise.all([indexSource(forwarded), resolveCard(route, backends, fetchImpl)]);
      log(JSON.stringify({ preview: route?.kind ?? "none", outcome: resolved.outcome, id: resolved.id ?? null, backend: resolved.backend }));
      if (resolved.listing) {
        send(200, resolved.cache, listingPage(resolved), LISTING_HEADERS);
        return;
      }
      if (resolved.listings) {
        send(200, resolved.cache, sellerPage(resolved), LISTING_HEADERS);
        return;
      }
      if (route?.kind === "listing" && resolved.outcome !== "error") {
        const tags = resolved.card ? renderTags(resolved.card) : siteTags(html ?? UNAVAILABLE_PAGE);
        send(200, resolved.cache, goneListingPage({ sold: resolved.outcome === "sold", tags }), LISTING_HEADERS);
        return;
      }
      if (html === null) {
        send(200, CACHE.unavailable, UNAVAILABLE_PAGE, hidden);
        return;
      }
      // A profile may fall back to the landing shell even after its metadata was resolved.
      const page = resolved.card ? applyCard(html, resolved.card) : null;
      send(200, page ? resolved.cache : resolved.card ? CACHE.notFound : resolved.cache, page ?? html, hidden);
    } catch {
      if (!res.headersSent) send(200, CACHE.unavailable, UNAVAILABLE_PAGE, hidden);
      else res.end();
    }
  };
}
