# Wardrobe HQ

A small personal wardrobe web app for the phone. Today shows one complete fit at a
time as a dressed figure, and you swipe between Safe, Styled and Wildcard. Once you
tap "Wore this", that fit stays on Today for the rest of the day. Beside the figure,
each piece has a care-symbol toggle: a hanger for available, a washtub for in the
wash. Closet and Laundry keep that availability honest, and dirty clothes never
appear in a fit. Socks and underwear are left out on purpose.

- **No AI in the app or API.** A ChatGPT scheduled task writes outfit batches into
  the same private Google Sheet ([docs/chatgpt-setup.md](docs/chatgpt-setup.md)).
- **One private Google Sheet** is the only data store
  ([docs/data-contract.md](docs/data-contract.md)).
- **Garment pictures are generated illustrations** (shape and colour inferred
  from each description), clearly labelled, not photos.
- **Design records:** `web/PRODUCT.md` and `web/.impeccable/` (product truth and
  the Today surface's direction contract) feed the design tooling.

```
GitHub Pages (static app) ──Authorization: Bearer <Google ID token>──▶ Cloudflare Worker ──service account──▶ Google Sheet ◀── ChatGPT scheduled task
```

## Repository layout

| Path | What |
|---|---|
| `shared/` | Data contract: zod schemas, sheet parsing, availability derivation, batch validation, outfit eligibility, operation planning. Used by both the Worker and the app. |
| `worker/` | Cloudflare Worker: Google ID-token verification (`jose`), Sheets REST client, endpoints, CORS. |
| `web/` | Vite + React app, illustrations (`web/src/art/`), PWA manifest and app-shell service worker, Playwright tests. |
| `fixtures/` | **Test data only** (invented `FX-` garments). |
| `scripts/` | Local mock API, JSON Schema generator, public-artifact checker, icon renderer, export → CSV. |
| `docs/` | Contract, schemas, ChatGPT setup, daily task prompt, deployment, operations. |
| `private/` | Git-ignored. Personal inputs (sheet export, filled-in prompt, scan denylist). Never committed or published. |

## Develop

Requires Node 22 or newer.

```sh
npm install
npm test                 # unit + Worker tests (vitest)
npm run typecheck
npm run dev:mock         # terminal 1: real Worker code on an in-memory TEST sheet, :8787
npm run dev -w web -- --mode mock   # terminal 2: app at http://localhost:5173/wardrobe-hq/
npm run test:e2e         # Playwright: iPhone-size WebKit + desktop Chromium (starts both servers)
```

Mock mode uses a fixed test token and test data. Its configuration is never
included in a production build; `npm run check:public` verifies that.

## Build and deploy

See [docs/deployment.md](docs/deployment.md). In short:

- **Worker:** `cd worker && npx wrangler deploy`. Secrets are set with
  `wrangler secret put`.
- **Frontend:** pushing to `main` runs `.github/workflows/pages.yml`, which tests,
  builds with the `WARDROBE_API_BASE` and `WARDROBE_GOOGLE_CLIENT_ID` repository
  variables, scans the bundle, and publishes `web/dist` to Pages.

The configuration names are listed in [.env.example](.env.example) (placeholders
only).

## Privacy and security

- The public bundle and repository contain code only. CI and
  `npm run check:public` scan tracked files and `web/dist` for keys, tokens,
  emails, mock configuration and (locally) every term in `private/denylist.txt`.
- **Sign-in:**
  - The app uses Google Identity Services once. The Worker verifies the Google ID
    token (signature, issuer, audience, expiry, and the owner's stable `sub`; until
    `OWNER_GOOGLE_SUB` is set, it fails closed).
  - It then issues the owner its own pass, signed with `SESSION_SECRET`: 90 days,
    renewed once a day while the app is used. The phone keeps it in localStorage so
    the home-screen app stays signed in, and sends it in the `Authorization` header
    (no cookies).
  - **Sign out everywhere** (Settings) records `auth.sessions_valid_after` in the
    sheet; every pass issued before then stops working within a minute.
    Rotating `SESSION_SECRET` does the same from the server side.
  - Without `SESSION_SECRET`, the app falls back to the hour-long Google token, kept
    in memory and sessionStorage only.
- The Worker reaches the sheet with a service account whose key lives only in
  Cloudflare secrets. Sheet writes use `RAW` input, so text starting with `=` is
  never executed as a formula.
- **Responses:**
  - CORS allows only the configured origins.
  - Private responses are `no-store`.
  - Logs redact credentials.
  - `/health` returns no configuration.
- The service worker caches only the public app shell (HTML/JS/CSS/icons), never
  API data or tokens. When offline, the app says so and won't accept changes.

## Docs

- [Data contract](docs/data-contract.md) and [JSON Schemas](docs/schemas/)
- [ChatGPT setup and handoff](docs/chatgpt-setup.md), [daily task prompt](docs/daily-task-prompt.md)
- [Deployment](docs/deployment.md)
- [Operations, limits and recovery](docs/operations.md)
