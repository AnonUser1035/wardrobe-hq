# Deployment

Three free-tier pieces, all set up once. No paid plans, Workers AI, cron triggers or
custom domains are used.

| Piece | Where | Holds |
|---|---|---|
| Static app | GitHub Pages (`/wardrobe-hq/` under the account's Pages host) | Code and public assets only |
| API | Cloudflare Worker `wardrobe-hq` on `workers.dev` | Auth checks, Sheets access, validation |
| Data | Your existing private Google Sheet | Everything personal |

## 1. Google Cloud (personal account)

Use a dedicated project under your personal Google account, not a work
organisation.

```sh
gcloud auth login                                    # personal account
gcloud projects create wardrobe-hq-<suffix> --account=<personal account>
gcloud services enable sheets.googleapis.com --project=wardrobe-hq-<suffix> --account=<personal account>
gcloud iam service-accounts create wardrobe-worker --project=wardrobe-hq-<suffix> --account=<personal account> \
  --display-name="Wardrobe HQ Worker"
```

**Service account key → Worker secret.** Don't leave the key file on disk:

```sh
gcloud iam service-accounts keys create /tmp/wardrobe-sa.json \
  --iam-account=wardrobe-worker@wardrobe-hq-<suffix>.iam.gserviceaccount.com --account=<personal account>
(cd worker && npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_JSON < /tmp/wardrobe-sa.json) && rm /tmp/wardrobe-sa.json
```

**Share the sheet** with `wardrobe-worker@wardrobe-hq-<suffix>.iam.gserviceaccount.com`
as **Editor** (Share button in Sheets). Untick "Notify people". The service account
sees only sheets shared with it.

**Sign-in client ID** (Google Cloud console; these steps can't be done from the CLI):
1. APIs & Services → OAuth consent screen (Google Auth Platform):
   - Branding: app name "Wardrobe HQ", your email.
   - Audience: External, Testing, and add your Gmail as a test user.
   - Scopes: none beyond the defaults (openid, email, profile).
2. Clients → Create client → **Web application**. Authorised JavaScript origins:
   - `https://<pages-host>` (the Pages host, e.g. your custom domain)
   - `http://localhost:5173`

   No redirect URIs.
3. Copy the client ID. It's public configuration, not a secret.

## 2. Cloudflare Worker

```sh
npx wrangler login
cd worker
# Put the client ID in wrangler.toml [vars] GOOGLE_CLIENT_ID, then:
npx wrangler secret put SPREADSHEET_ID          # from the sheet URL
npx wrangler secret put ALLOWED_ORIGINS         # https://<pages-host>,http://localhost:5173
openssl rand -base64 48 | npx wrangler secret put SESSION_SECRET   # keeps the phone signed in (90-day passes)
npx wrangler deploy
```

Sign-in is closed until you set the owner. Open the app, sign in, and the error
screen shows your Google account ID. Then:

```sh
npx wrangler secret put OWNER_GOOGLE_SUB
```

`curl https://wardrobe-hq.<subdomain>.workers.dev/health` should return
`{"ok":true,...}` with no configuration in it.

## 3. GitHub Pages

```sh
gh repo create wardrobe-hq --public --source=. --push
gh variable set WARDROBE_API_BASE --body "https://wardrobe-hq.<subdomain>.workers.dev"
gh variable set WARDROBE_GOOGLE_CLIENT_ID --body "<client id>"
gh api -X POST repos/<owner>/wardrobe-hq/pages -f build_type=workflow
gh workflow run "Deploy Pages"
```

If the account's user site has a custom domain, project sites are served under it
at `https://<custom-domain>/wardrobe-hq/`. This needs no DNS change and doesn't
touch the user-site repository.

## 4. First run in the app

1. Settings → **Sheet setup** → Run setup. This creates the app tabs and removes
   `Clean` from the Status dropdown.
2. Item Extras: in Closet → an item → App settings, mark identical copies as
   *Identical copies*, leaving the count blank if unknown, and set slots for any
   items whose category doesn't say (suit jacket vs trousers, belt).
3. Today → **Confirm availability**.
4. On the iPhone: Safari → Share → **Add to Home Screen**, then sign in once inside
   the home-screen app. It has its own cookies, separate from Safari's.

## Checks before calling it live

- `npm test`: unit and Worker tests.
- `npm run test:e2e`: browser tests at iPhone size (WebKit) and desktop.
- `npm run check:public`: no secrets or personal data in tracked files or in
  `web/dist`.
- Real iPhone, in Safari and as a home-screen app: sign in, mark dirty, refresh,
  Clean / Everything's clean, undo.
