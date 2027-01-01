# hemu.krd

Public website for **Hemû**, the marketplace for Kurdistan, including the public catalogue,
policies, support, mobile app links and browser authentication pages.
[hemu.krd](https://hemu.krd) uses Firebase Hosting in project `hemu-fd2f4`,
target `public-site`. This hosts the public website independently of the
mobile app's backend environment.
See the [cross-repo system map](https://github.com/BotanAtomic/hemu-supabase/blob/main/docs/SYSTEM-ARCHITECTURE.md).

## Commands

Use Node 22 and install dependencies with `npm ci`.

| Command | Job |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run build` | Type-check and build into `dist/`. |
| `npm run preview` | Preview the built site locally. |
| `npm test` | Test the CAPTCHA protocol and page, landing language, cache headers, catalog and shared links. |
| `npm run smoke -- https://hemu.krd` | Check hosted routes, app links and headers. |
| `npm run deploy` | Build and deploy the Firebase Hosting target (not the preview function). |

The pre-PR gate is `npm test && npm run build`, also run by CI's `build` job.

## Routes and app links

`firebase.json` owns Hosting routes and response headers. `/u/<id>`,
`/signup` and root usernames such as `/seller.one` use the legacy fallback when no preview is available.
For well-formed profile ids and usernames, the Firebase function `sharepreview`
serves the seller and their listings; for `/listing/<id>` it serves the listing
itself. Both carry the button that leads to the same place in the app. It asks
the production API first and falls back to staging (`HEMU_BACKENDS` in
`functions/.env`), so nothing changes at public launch. See
[Shared links](docs/share-previews.md) for its configuration, local testing,
deployment (Blaze plan) and cost.

The `hemu-web` Cloud Run service in `europe-west1` serves the read-only
catalogue at `/`, `/<language>/home` and the [local collections](docs/share-previews.md#public-catalog)
at `/<language>/<city>/<collection>` for `ckb`, `ku`, `en`, `ar`, `tr` and `fa`.
Only these pages receive the service's per-request CSP nonce and
browser geolocation. Hosting forwards the catalogue assets and a small set
of public API reads. The service is built in the private hemu-web repository.
Deploy a compatible service revision before changing its rewrites.

The build moves the tour to `share-fallback.html` so static file precedence
does not shadow the root rewrite. Keep the explicit `/index.html` rewrite
for the existing share preview function. The Vite preview alone does not
exercise Firebase Hosting routes.

The `sharepreview` function serves `/sitemap.xml` and the anonymous
`/catalog-click/` counters. Keep the Web rewrite and its header rule in sync
with `functions/collections.mjs`. The catalog and sitemap use only the
production API. Hosting serves `/robots.txt`. The public home identifies the
site and organization with the app icon. `/app` is the canonical download page.

`/privacy`, `/terms`, `/data-deletion`, `/support`, `/auth/captcha` and
`/auth/callback` serve their own pages. Keep explicit rewrites ahead of `/*`,
which must stay last; unknown deeper paths return HTTP 404.

Apple and Android association files live in `public/.well-known/` and name
both `krd.hemu.app` and `krd.hemu.app.staging`. Keep the AASA exclusions for
site pages, authentication pages and static assets before its username catch-all.
Replace `assetlinks.json` when Android signing certificates change, retaining
the fingerprints needed by distributed builds. See [CAPTCHA](docs/auth-captcha.md)
for the browser challenge protocol and authentication recovery page.

## Deploy and rollback

Manual `npm run deploy` uses the local service-account credential file at
`$HOME/.config/hemu/firebase/release-service-account.json` when present.
Set `GOOGLE_APPLICATION_CREDENTIALS` to use another credential file. The command
isolates Firebase's saved login and ignores `FIREBASE_TOKEN` when using this file;
without one, it uses the existing Firebase CLI login. Credentials are passed only
to Firebase, never to the site build. This Mac uses keyless service-account
impersonation. Keep the private credential file outside the repository with mode
`600`. The account needs Firebase Hosting Admin, API Keys Viewer and Service Usage
Consumer on `hemu-fd2f4`.

CI deploys pushes to `main` and manual runs on `main` using Google OIDC and
the `firebase-hosting-live` environment. Same-repository PRs get a Firebase
preview channel and smoke check. Both deploy the `dist` that the `build` job
tested; they do not reinstall or rebuild. Live deployment runs the same smoke command
against `https://hemu.krd`; local preview does not exercise Hosting configuration.
For rollback, restore a known-good release from the Firebase console's Hosting
release history, then run `npm run smoke -- https://hemu.krd`.
Before rolling back, confirm that the release's AASA and `assetlinks.json` still match the current iOS Team ID / app IDs and Android signing fingerprints; otherwise app links break.
