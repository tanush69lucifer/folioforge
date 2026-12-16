# FolioForge — PS 01 | Team Genzis

> Type a GitHub username, and in about 20 seconds you get a **live portfolio website** and a **one-page ATS-friendly resume PDF**. The copy is written by AI, the design comes from 3 templates, and **Sync** keeps it up to date without overwriting your edits.

## Team
| Name | Roll No. | GitHub | Primary responsibility |
|------|----------|--------|------------------------|
| Tanush Bhardwaj | 2415800083 | [tanush69lucifer](https://github.com/tanush69lucifer) | Backend lead: GitHub service (pagination, ETags, quota), caching, generation job + SSE, models, security middleware |
| Tanisha Tayal |2415800082 | [tanishatayal06](https://github.com/tanishatayal06) | AI / data: scoring algorithm, README cleaning, AI prompts + Zod + fallbacks, resume PDF, sync merge, seed data |
| Tanya Goyal | 2415800084 | [Tanyagoyal14](https://github.com/Tanyagoyal14) | Frontend lead: 3templates, public page (ISR, SEO, OG ),Authentication, GitHub OAuth, validators,editor, drag-reorder |
| Malik |2415800080 | [codermalik9119-ui](https://github.com/codermalik9119-ui) | Full-stack: auth + editor (drag-reorder, autosave, undo, live preview), generation UI |
| Sumit Chaudhary | | [sumit-chaudhary11](https://github.com/sumit-chaudhary11) | Full-stack: design system, landing, dashboard, analytics, admin, routes, Swagger |

## Live Links
- Frontend: https://… (Vercel)
- Backend : https://… (Render) · Swagger: `<backend>/api/docs`
- Demo video: https://…

## Quick start (fresh machine, about 2 minutes)
Requires **Node 20+**. MongoDB is optional: if `MONGO_URI` is empty, the API starts an **in-memory MongoDB and seeds it automatically**.

```bash
git clone <repo-url> folioforge && cd folioforge
npm install                       # installs server + client (npm workspaces)
cp server/.env.example server/.env    # optional: add GITHUB_APP_TOKEN, GEMINI_API_KEY, MONGO_URI
cp client/.env.example client/.env.local
npm run build                     # production build of the Next.js client
npm start                         # API :5000 + web :3000
# or for development (hot reload):  npm run dev
```
Open http://localhost:3000. For API docs, open http://localhost:5000/api/docs. Run the tests with `npm test`.

> Windows: use `copy server\.env.example server\.env` and `copy client\.env.example client\.env.local`.

| Script | What it does |
|---|---|
| `npm run dev` | API (node --watch) + Next dev server |
| `npm run build` | `next build` for the client |
| `npm start` | API + `next start` (production) |
| `npm run seed` | Re-seeds the DB in `MONGO_URI` (in-memory mode auto-seeds on every start) |
| `npm test` | 19 unit tests: scoring, sync merge, AI fallback, 1-page PDF |

## Test Credentials
| Role | Email | Password |
|---|---|---|
| Admin | admin@demo.com | Admin@123 |
| Creator (Minimal, published) | aarav@demo.com | Creator@123 |
| Creator (Bento, published) | meera@demo.com | Creator@123 |
| Creator (Terminal, published) | kabir@demo.com | Creator@123 |
| Creator (no portfolio yet) | new@demo.com | Creator@123 |

Seeded public pages: `/u/aarav`, `/u/meera`, `/u/kabir`.

## Tech Stack
**Frontend:** Next.js 15 (App Router, ISR, `next/og` OG images, sitemap), React 19, hand-built design system (CSS container queries, no UI kit), pure-SVG charts (donut, heatmap, line).
**Backend:** Node.js, Express 4, Mongoose 8, Zod, jsonwebtoken, bcryptjs (cost 12), helmet, cors, express-rate-limit, express-mongo-sanitize, pdfkit, swagger-ui-express, mongodb-memory-server.
**AI:** Gemini (JSON mode), then Groq (JSON mode), then a built-in offline writer. The chain **never fails** a generation.

## Features
- [x] AUTH-1 Email signup/login, bcrypt, JWT, protected routes, admin seeded
- [x] AUTH-2 Sign in with GitHub (OAuth, `state` CSRF check, `read:user`, token AES-256-GCM encrypted)
- [x] GEN-1 Profile + paginated repos (100/page, capped at 300) + READMEs for the top 12 candidates only
- [x] GEN-2 Live progress over **SSE** (step / complete / error, with replay for late subscribers)
- [x] GEN-3 Documented ranking formula; forks, archived and empty repos excluded; top 6 featured
- [x] GEN-4 AI descriptions, tags and bio validated with Zod; retry once; provider chain with fallback
- [x] GEN-5 Contribution heatmap (GraphQL `contributionsCollection`, when a token is present)
- [x] CACHE-1 Snapshot in MongoDB with TTL index. A repeat generation within 24h makes **0 GitHub calls**
- [x] CACHE-2 ETag conditional requests (304s are free); quota tracked and charted
- [x] ED-1 Edit bio/headline/descriptions, hide/show, **drag-reorder**, custom projects
- [x] ED-2 Experience, education, achievements, skills, social links
- [x] TPL-1 3 distinct templates (Minimal / Bento / Terminal), live preview, switching without data loss
- [x] TPL-2 Accent colour, light/dark, font pair
- [x] PUB-1 Publish to `/u/:slug`, unpublish, custom unique slug (409 + 3 suggestions)
- [x] PUB-2 SEO meta, auto-generated OG image, `sitemap.xml`, `robots.txt`, JSON-LD
- [x] PDF-1 One-page resume (pdfkit, single column, clickable links, unit-tested to stay one page)
- [x] SYNC-1 Merge with field-level `isEdited` flags; new repos added hidden; deleted repos marked missing
- [x] AN-1 Views/day (deduped by hashed visitor), resume downloads, top clicked projects, referrers
- [x] ADM-1 KPIs, quota chart, generation log, users, portfolio takedown/restore, template toggles
- [x] PRE-1 Visitor preview (unsaved, 3/hour/IP)
- [x] PERF-1 Public portfolio responses cached in memory for 60 s (cleared on any portfolio write, `X-Cache: HIT/MISS`) + gzip on JSON (SSE stream excluded)
- [x] PRIV-1 **Optional private repos mode**: read-only GitHub App, user picks repos, token revoked immediately, names/metadata only (see below)
- [ ] EXP-1 Static HTML zip export (not done)
- [ ] AI-2 README improver (not done)

## Architecture
```
Browser ──► Next.js (web :3000)
            ├─ /u/[slug]  server-rendered + ISR (revalidate 60s) ─┐
            ├─ /u/[slug]/opengraph-image (next/og)                 │  fetch API_URL_INTERNAL
            └─ /app, /admin  client components ── Bearer JWT ──────┼──► Express API (:5000, /api/v1)
                                                                     │     routes → validators (Zod) → controllers → services
                                                                     │     services: github ▸ score ▸ ai ▸ generation/sync ▸ pdf
                                                                     │        │            │
                                                                     │   GitHub REST/GraphQL   Gemini → Groq → local
                                                                     └──► MongoDB (users, snapshots[TTL], portfolios,
                                                                            generations, events[TTL 180d], apiquotas, templates)
```
The full design (sequence diagrams, data model, caching, security) is in [`docs/SYSTEM_DESIGN.md`](docs/SYSTEM_DESIGN.md) and in the PDF next to it.

### Project score (GEN-3)
```
excluded if fork || archived || size === 0
score = 30 * log10(stars + 1) / log10(101)   // 0..30, saturates at 100 stars
      + 25 * recency(pushedAt)              // 1.0 if < 30 days, linear to 0 at 2 years
      + 20 * readmeQuality                  // 0.4·length(≤1500) + 0.2·≥2 headings + 0.2·images + 0.2·setup/usage section
      + 15 * (homepage ? 1 : 0)
      + 10 * (topics.length > 0 ? 1 : 0)
featured = top 6 by score (ties → most recent pushedAt)
```
Language stats are the sum of bytes across non-fork repos (repo size × primary language, 0 extra API calls). The top 6 are shown and the rest are grouped as "Other".

### Rate-limit strategy (what the evaluator checks)
1. **One door:** every GitHub request goes through `GitHubClient.request()`, which counts calls, sends `If-None-Match`, and records `x-ratelimit-*` into `apiquotas`.
2. **Snapshot cache:** a snapshot within TTL means 0 calls. The generation screen and the admin log show `githubCalls` and `cacheHits`.
3. **READMEs for 12 candidates only** (pre-scored without READMEs), never for every repo.
4. **Sync uses ETags.** Unchanged profile, repos and READMEs return 304, which does not count against the limit.
5. **The user's own OAuth token is used when available**, so each user spends their own quota.
6. On a 403 rate limit we read `x-ratelimit-reset` and say "try again in N min".

## API Documentation
Swagger UI is at **`/api/docs`** and the raw spec at `/api/openapi.json`. All responses use `{ success, data }` or `{ success:false, error:{ code, message, details } }`.

| Method | Endpoint | Access |
|---|---|---|
| POST | /auth/register · /auth/login | Public |
| GET | /auth/github · /auth/github/callback | Public |
| GET | /auth/me | Auth |
| POST | /generations → `{ jobId }` | Creator |
| GET | /generations/:jobId/stream (SSE) | Owner |
| POST | /preview | Public (3/h/IP) |
| GET / PATCH | /portfolios/me | Creator |
| PATCH | /portfolios/:id (**403 if not owner**) | Creator |
| POST | /portfolios/me/sync · /publish · /unpublish · /ai/retry | Creator |
| GET | /portfolios/me/analytics · /portfolios/slug-check | Creator |
| GET | /public/portfolios/:slug · /resume.pdf | Public (404 if unpublished) |
| POST | /public/portfolios/:slug/events | Public |
| GET | /templates · /public/sitemap · /public/portfolios | Public |
| GET | /admin/stats · /admin/quota · /admin/generations · /admin/users · /admin/portfolios | Admin |
| PATCH | /admin/portfolios/:id (take down / restore) · /admin/users/:id · /admin/templates/:key | Admin |
| GET | /private/status · /private/pending | Creator |
| POST | /private/start → `{ url }` · /private/select | Creator |
| GET | /private/callback (GitHub redirect) | Public (state-checked) |
| DELETE | /private (remove all private data) | Creator |
| POST · GET · DELETE | /private/device · /private/device/:id (scan-to-connect) | Creator |
| DELETE | /private/repos/:repoId (hide one) | Creator |
| GET | /private/scan/:token · /private/phone/installed (phone pages) | Public (token-checked) |

## Private repos mode (optional)
Public mode works exactly as before and needs nothing extra. Private mode is an opt-in button on **Generate → Include private repos**.

**Scan with phone (default)**
1. Type the username, tick **🔒 Also include private repos**, click Generate. The public portfolio is generated exactly as before.
2. A **QR code + 8-character code** appears. The owner scans it, enters the code on GitHub and taps **Authorize** (GitHub Device Flow).
3. First time only: a second QR opens the app's install page, where they pick which repos to share and tap **Install**.
4. The laptop polls in the background (respecting GitHub's interval), checks the approving account **is** that username, saves every shared repo automatically and revokes the token. A different account → nothing is saved.
5. Hide single repos or remove everything on **Private repos**.

Requires **Enable Device Flow** ticked in the GitHub App settings.

**Scan-only (no code to type)** — when the phone can reach this API over the internet:
- The QR opens `PRIVATE_PUBLIC_URL/api/v1/private/scan/<token>` → GitHub **Authorize** → back to our callback → done. First time also **Install**; after that it's scan → done. The typed code stays as a fallback under *"Can't scan?"*.
- Set it up with a tunnel (testing) or a deployed API (real use):
  1. Tunnel: `winget install --id Cloudflare.cloudflared`, then `cloudflared tunnel --url http://localhost:5000` → copy the `https://….trycloudflare.com` URL (it changes every run). Deployed: use your API's https URL.
  2. `server/.env`: `PRIVATE_PUBLIC_URL=https://….trycloudflare.com` and restart.
  3. GitHub App → **Add Callback URL** `https://…/api/v1/private/callback` (keep the localhost one) and set **Setup URL** to `https://…/api/v1/private/phone/installed`. Save.
- Without `PRIVATE_PUBLIC_URL` the QR + code (device flow) is used, which works on plain localhost.

**One tap, then zero (recommended)** — add the app's identity so the server reads repos through the user's installation:
1. GitHub App → copy the **App ID**; you already generated a **private key** (`.pem`). Keep the `.pem` **outside** the repo.
2. Tick **Request user authorization (OAuth) during installation** and save (GitHub hides the Setup URL then; that's fine).
3. `server/.env`:
   ```
   GHAPP_ID=6253861
   GHAPP_PRIVATE_KEY_PATH=C:\Users\you\keys\folioforge-private.pem
   ```
4. Result: **first time** scan → tap **Install** → done. **Every time after** scan → done (GitHub re-checks identity silently). If you signed in to FolioForge with that same GitHub account, there's **no scan at all**.
- Identity is still proven on every scan (the phone's GitHub login must equal the username) and installation tokens are 1-hour, read-only (metadata) and revoked after each read. Access lasts until the user uninstalls the app on GitHub.

**Approve in this browser (alternative)**
1. The creator clicks **Connect GitHub (read-only)** and approves on github.com (we never see a password).
2. On GitHub they install our app on **only the repos they choose**.
3. The server exchanges the code for a short-lived token, reads repo **names, language, stars, dates** and the private contribution count, then **revokes the token immediately** (`DELETE /applications/{client_id}/token`). The token is never stored or logged.
4. The creator ticks which repos to show (list kept in memory for 15 min). Only the ticked ones are saved.
5. Portfolios show them as **🔒 Private work** with no link, in all 3 templates and the resume PDF. **Remove my private data** wipes it.

**Failure handling:** every call has a timeout plus one retry. Denied, expired or failed approvals send the user back with a clear message. Generation, sync and the cache never call this code, so a GitHub problem here can't break a normal portfolio. If revoking fails it is logged and the token still expires on its own.

**One-time setup (about 5 minutes)**
1. Go to **github.com/settings/apps → New GitHub App**.
2. Name it (e.g. `FolioForge Private`), Homepage URL `http://localhost:3000`.
3. **Callback URL:** `http://localhost:5000/api/v1/private/callback`.
4. **Setup URL:** `http://localhost:3000/app/private?status=installed`, and tick **Redirect on update**.
5. Tick **Enable Device Flow**. **Webhook:** untick *Active*.
6. **Permissions:** Repository → **Metadata: Read-only** only. Nothing else.
7. **Where can this app be installed:** Any account. Click **Create GitHub App**.
8. Copy the **Client ID**, click **Generate a new client secret**, and note the app's URL name (`github.com/apps/<slug>`).
9. Add to `server/.env` and restart:
   ```
   GHAPP_SLUG=folioforge-private
   GHAPP_CLIENT_ID=Iv23li...
   GHAPP_CLIENT_SECRET=...
   ```
For a deployed site, use your real URLs in steps 2–4 (they must match `SERVER_URL` and `CLIENT_URL`).

## Known Limitations
- Generation jobs run in-process (no Redis/BullMQ), so a restart marks running jobs FAILED (they can be retried).
- Language bytes are estimated from repo size × primary language to save API calls.
- The OAuth token is passed to the client in the URL fragment and stored in localStorage (no refresh-token rotation).
- EXP-1 (static zip export) and AI-2 (README improver) are not implemented.
- The private-repos review list is kept in server memory for 15 minutes; a restart in that window means connecting again.
