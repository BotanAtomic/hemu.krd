# Shared links

Chat apps build a link card from a page's `<title>`, description, Open Graph
and Twitter tags, without running its JavaScript. The function `sharepreview`
(`functions/`) gives shared listing and profile links their own card. A person
without the app who opens a listing link gets [the listing's page](#listing-page),
and one who opens a profile link gets [the seller's](#seller-page). Shared app links behave as before. The Apple association excludes the web catalog.

## Routes

`firebase.json` sends the following routes to Cloud Run service `sharepreview`
in `europe-west1`:

| Path | Shape |
| --- | --- |
| `/listing/<id>` | 22-character compact id (mobile `src/lib/compactUuid.ts`) or canonical UUID |
| `/u/<id>` | same |
| `/<username>` | `^/[A-Za-z0-9][A-Za-z0-9._]{1,18}[A-Za-z0-9]$` |

The function also serves `/sitemap.xml` and `/catalog-click/**`. Hosting routes
the [city catalog](#public-catalog) directly to `hemu-web`.

Hosting serves exact static files before rewrites, so `/privacy`, `/terms`,
`/data-deletion`, `/support`, `/auth/*`, `/.well-known/*`, `/og.jpg`,
`/lang.js`, `/listing.js`, `/404.html` and `/assets/*` never reach the function. `/signup` is
rewritten to `index.html` before the username rule. Any other path, such as
`/listing/x` or `/listing/a/b`, keeps the old rewrites. The function applies the
backend's full username rule: 3–20 characters, no `..`, `._` or `__`. It also
refuses the backend's reserved names, except `hemu`, the official account's
username, and the site's own file names. Those paths
never cause a backend call.

## Cards

| Link | Title | Description | Image |
| --- | --- | --- | --- |
| Active listing | `<title> · <price>` | `<city> · <condition> · <start of description>` | Cover photo, `fullUrl` (at most 720 px), with size when known |
| Sold listing | `Sold · <title>`, or `Sold on hemû` when the API gives no title | `This listing is no longer available. See more on hemû.` | `og.jpg` |
| Profile | `<name> on hemû` | `@<username> · <N> listings · <city>` | Avatar, else `og.jpg` |

Missing parts are omitted. Prices follow the app's English `formatPrice`: the
listing's own currency, grouped digits, `$`/`₺` before the amount, `IQD` before
it, `SP` and `تومان` after it, `Free` for zero, and the amount in an LTR isolate.
The description is collapsed and cut near 150 characters at a word boundary.
Cards are English; add a language as another entry in `LABELS` in
`functions/preview.mjs`.

An anonymous `GET /listings/{id}` returns `LISTING_SOLD` (404) for a sold
listing. That error body has no title or photo, so a sold card names neither.
Deleted, hidden, paused, expired and blocked items, and unknown ids, get
`NOT_FOUND`: a listing link then serves the "no longer available" page, and any
other link `index.html` byte for byte. Backend errors, timeouts and malformed
ids always serve `index.html`. All of them answer HTTP 200 with the generic card.

## Listing page

`functions/listing-page.mjs` renders the listing for a visitor who does not have
hemû: price, title, city, condition, photos and description. It never shows the
seller's name or whether they gave a phone number. The page is one CDN copy for
everybody, so it holds each text in the six languages and each button for the
three kinds of device; the stylesheet shows the ones `/lang.js` picked. Without
scripts it reads in Soranî with both store buttons. Its wording copies the app's
`locales/<language>/common.json`. It is `noindex`: a listing belongs to its
seller, who can delete it at any time.

The main button leads to the same listing in the app:

- **Android.** An intent URL opens the listing in hemû. When the app is missing,
  the browser goes to Google Play with the install referrer
  `utm_source=hemu.krd&utm_medium=listing&utm_content=<compact id>`, which the app
  reads on its first launch to open that listing (from version 1.0.39, mobile
  `src/lib/installReferrer.ts`: change both together). `public/listing.js` uses
  the Google Play link directly inside another app's web view.
- **iPhone.** The App Store tells an app nothing about where an install came
  from. Safari draws Apple's own banner (`apple-itunes-app`), whose button opens
  the listing when hemû is installed.
- **Anything else.** Both store buttons.

A sold, deleted or hidden listing gets a short page saying so, with a button to
`/app`. Photos come from the image CDN `media.hemu.krd`, which the API uses for
callers that announce app 1.0.28 or later, so the function sends that version.
Staging has no image CDN: its photos, like any the API names on Supabase, are
shown as the stored files, never resized, because Supabase bills every resized
photo.
`firebase.json` allows their hosts in the page's content security policy: Hosting
applies its own headers over the function's.

## Seller page

`functions/seller-page.mjs` renders the seller behind `/<username>` or `/u/<id>`
in the same way: photo, name, username, city, year they joined, number of active
and sold listings (a zero is left out), then their 48 newest active listings,
each leading to its listing page. It is `noindex` and never says whether they
gave a phone number. The main button leads to the same profile in the app; the
Google Play referrer says `utm_medium=profile`, which the app does not read yet,
so a new install opens on the home screen.

It takes a second API call, `GET /users/{id}/listings`, to the backend that
knows the seller. When that call fails, the link serves `index.html` with the
seller's card, cached for seconds, rather than a shop that looks empty.

In `firebase.json`, the header rule for usernames only adds the photo hosts:
`/privacy` and other site pages have the same shape, so a `noindex` there would
remove them from search engines. The function sends that header itself.

## Public catalog

The six site languages share the fixed city, category, brand and model routes
in `functions/collections.mjs`. The home menus and city pages use the same
category labels. Production must be enabled. There is no staging fallback.
The car subtype has no separate deal field. Rent has no inferred billing period.
Model queries may return similar items, so a card also needs an exact brand
and model attribute match after normalizing case, spaces, underscores and hyphens.

The first page uses the public one-item count probe, then its opaque cursor
for up to 47 more items. These requests stay out of the API's search log.
They share a 30-second per-collection cache across languages. Only active,
unexpired public cards in the selected city or its neighborhoods qualify. Cards without a
usable photo or safe title are omitted. Positive car prices outside USD 100 to
1,000,000 are omitted from this web selection to limit accessories and
currency mistakes. A genuine listing can be excluded by that heuristic.

A first page can be indexed with at least 10 eligible listings, 3 sellers and
2 local publication days in the sample. This last test approximates supply
regularity. It cannot establish continuous availability. The sitemap advertised
in robots.txt uses the same decision. Sparse pages and free filters carry
noindex. Web keeps only the heading and introduction available for snippets
and excludes photos from image indexing. An incomplete sitemap returns 503.

On hemu.krd, Web sends a same-origin HEAD request for a listing click
or a store link in the download dialog. The existing `listing.js` still
handles app and store links on shared pages with a catalog referrer.
The function logs only catalogClick (listing, intent or store), lang
and slug for these requests. Erbil keeps the original unprefixed
slug. Other cities include their name in the slug. The counter omits credentials, referrers,
listing ids and visitor ids. These are best-effort counts. A tap does not
confirm an app open, a Google referral or a seller contact.

## Shared link behaviour and safety

- Reads only the path, the method and `X-Forwarded-Host`. It never reflects
  the query string. Ids and usernames are validated before any call, and path
  segments are encoded.
- Calls only the public APIs listed in `functions/.env`, in that order and one
  at a time (production first, so a production item costs one call). It sends
  no key or token, uses one GET per backend (and one more for a seller's
  listings) with a 2.5 s timeout, no retries
  and no redirects, and reads at most 256 KB. It pins `x-region` to each
  database region. Worst case is three timeouts, 7.5 s, plus the `index.html` read
  running alongside, inside the function's 10 s limit.
- Uses an image only when it comes from the public storage path of the backend
  that answered, or from the image CDN in front of it. A resizing address on
  Supabase becomes the stored file's. Signed URLs, other hosts and the other
  backend's host are refused.
- Every value is HTML-escaped (`& < > " '`) after control characters and bidi
  overrides are removed and whitespace is collapsed. Lengths are capped.
- Answers only GET and HEAD (405 otherwise) and sets no cookies. It sets the
  site's security headers itself. It logs `{preview, outcome, id, backend}`
  with ids and the answering backend's name (null when none answered), never a
  username, name or text.
- Fetches `index.html` from the requesting Hosting host, so a release's own page
  is used and a Hosting-only deploy can never leave the function serving stale
  asset names. Only `hemu.krd`, `hemu-fd2f4.web.app`,
  `hemu-fd2f4.firebaseapp.com` and `hemu-fd2f4--*.web.app` are allowed;
  anything else uses `hemu.krd`. Each instance keeps a copy for 5 minutes,
  and a stale copy when Hosting cannot be read. A cold instance that cannot
  read the page serves a minimal generic page, uncached. A listing's own page,
  sold and gone included, and a seller's do not need it.
- CDN caching, by outcome. "Error" means a 5xx, 401, 403, 408, 429,
  network failure, timeout, malformed JSON or oversized reply from a backend.

  | Outcome | `Cache-Control` |
  | --- | --- |
  | Found or sold in the first backend | `public, max-age=300, s-maxage=600` |
  | Found or sold in a later backend, every earlier one cleanly not found | same (long) |
  | Found or sold in a later backend after any error | `public, max-age=0, s-maxage=30` |
  | Not found anywhere, no error | `public, max-age=60, s-maxage=120` |
  | Not found anywhere, any error | `public, max-age=0, s-maxage=30` |

  A chat app keeps its own copy of a card, often for hours, so an edited
  listing can show its old card there.

## Configuration

`functions/.env` sets `HEMU_BACKENDS=production,staging`: the backends to ask,
in order. Names come from the fixed `BACKENDS` table in `functions/preview.mjs`
(`production` is project `spfwebddkaxvqslyxvln`, `staging` is
`vtuvotfgjhpkygrzxlom`); configuration never supplies a URL. An unknown name, an
empty value or item, or a repeated name fails at startup. A single name works.
Unset means `production,staging`.

For a listing id, a profile id or a username, the first backend that has the
item wins, so a username in both is production's. A not-found (400, 404,
410, 422, a hidden or mismatched payload) moves on to the next backend. A
sold listing (`LISTING_SOLD`) is a definitive answer and does not move on. An
error also moves on, so a production hiccup does not break staging links, but
the response is then cached briefly (table above). Nothing needs switching at
public launch. Staging links keep their cards while `staging` stays listed. To
drop it later, set `HEMU_BACKENDS=production` and redeploy the function.

## Local testing

`npm test` covers rendering, escaping, prices, fallbacks and routing. To check
real data, run the handler under plain Node. Before running, build the
site with `npm run build`; no credentials are needed:

```js
// /tmp/serve.mjs
import http from "node:http";
import { readFile } from "node:fs/promises";
import { createHandler } from "<repo>/functions/handler.mjs";
import { parseBackends } from "<repo>/functions/preview.mjs";
const page = await readFile("<repo>/dist/index.html", "utf8");
http.createServer(createHandler({ backends: parseBackends("production,staging"), indexSource: async () => page }))
  .listen(5099, "127.0.0.1");
```

Then `curl -s http://127.0.0.1:5099/listing/<compact id>`. To look at a listing
page, serve `dist` for every other path too. `firebase emulators`
does not emulate `run` rewrites, so it cannot replace this check.

## Deploy

Cloud Functions requires the Blaze (pay-as-you-go) plan on `hemu-fd2f4`. The
owner must do the following, in this order:

1. Upgrade `hemu-fd2f4` to Blaze in the Firebase console (Usage and billing).
   Optionally set a budget alert in Cloud Billing.
2. Deploy the function from a clean checkout. The first deploy enables the
   Cloud Functions, Cloud Build, Artifact Registry, Cloud Run and Eventarc
   APIs, and sets a container cleanup policy:

   ```bash
   (cd functions && npm ci)
   npx --yes firebase-tools@15.24.0 deploy --only functions:sharepreview \
     --project hemu-fd2f4 --force
   ```

   `--force` only accepts the Artifact Registry cleanup policy. The deployer
   needs Cloud Functions Admin, Service Account User on the runtime service
   account, and Artifact Registry/Cloud Build access (Owner or Editor covers
   all of these).
3. Only then merge the Hosting change, or run `npm run deploy`. A Hosting
   release with these rewrites must not go live before the service exists.
   CI keeps deploying Hosting only and needs no new permissions.
4. Check: `npm run smoke -- https://hemu.krd` and
   `curl -s https://hemu.krd/<username> | grep og:`. Then paste a link into the
   [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/),
   which also refreshes its cached card.

Redeploy the function only when `functions/` changes, after the Hosting release
that carries its scripts and headers. Hosting releases do not need it. To roll back, remove the `run` rewrites and deploy Hosting. The
function can stay deployed or be deleted with `firebase functions:delete
sharepreview --region europe-west1`.

## Cost and latency

Cloud Functions has no Spark (free plan) tier. On Blaze, the
[Firebase pricing page](https://firebase.google.com/pricing) (read 2026-11-15)
lists these no-cost allowances per month:

- 2M invocations, then $0.40 per million
- 400K GB-seconds and 200K CPU-seconds
- 5 GB outbound networking, then $0.12/GB

Container images in Artifact Registry are billed separately; the cleanup
policy keeps them small. A cold sitemap read can issue up to two public GETs per
collection, with at most six simultaneous reads per sitemap. Language variants
reuse each result. The CDN caches a successful sitemap for one minute.

`minInstances` is 0, so nothing is billed while idle. The trade-off is a cold
start: the first crawl after a quiet period waits for the instance to start
(typically about 1–3 s) plus the API call, and the API has its own cold
isolate. Crawlers wait several seconds, and the timeouts keep the total under
about 5.5 s in the worst case.
