# FolioForge (PS-01 GitHub → Portfolio Generator) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A running MERN monorepo that turns a GitHub username into a published portfolio (3 templates) + one-page resume PDF, with caching, sync-merge, analytics and admin.

**Architecture:** npm-workspaces monorepo. `server/` = Express + Mongoose + Zod REST API at `/api/v1` (services layer: github → score → ai → generation/sync → pdf). `client/` = Next.js 15 App Router; `/u/[slug]` is server-rendered with ISR (`revalidate: 60`) for SEO/OG; app shell is client components talking to the API with a Bearer JWT.

**Tech Stack:** Node 20+, Express 4, Mongoose 8, Zod 3, jsonwebtoken, bcryptjs, helmet, cors, express-rate-limit, express-mongo-sanitize, pdfkit, swagger-ui-express, mongodb-memory-server (fallback DB), Next.js 15, React 19.

**Spec:** `docs/PS01_GitHub_Portfolio_Generator.pdf` (the exam PS) + design approved in chat 2026-12-09 (summarised in `docs/SYSTEM_DESIGN.md`).

## Global Constraints
- Base URL `/api/v1`; success `{ success: true, data }`; error `{ success: false, error: { code, message, details? } }`.
- Score: `30*log10(stars+1)/log10(101) + 25*recency + 20*readmeQuality + 15*homepage + 10*hasTopics`; fork/archived/size 0 excluded; top 6; ties → most recent pushedAt.
- READMEs fetched for top 12 pre-score candidates only; trimmed to 6000 chars, badges/HTML stripped.
- AI JSON per project `{ description ≤220 chars, tags 1..5 }`; retry once; provider chain Gemini → Groq → local writer → GitHub description.
- Snapshot TTL `SNAPSHOT_TTL_HOURS` (24); repeat generation within TTL = 0 GitHub calls.
- Slug `^[a-z0-9-]{3,30}$`, unique, 409 + 3 suggestions.
- Sync: 429 if < 10 min; 409 SYNC_IN_PROGRESS on concurrent; isEdited fields never overwritten; deleted repos marked `missing`.
- Views deduped by sha256(ip+ua+date); raw IP never stored. Unpublished slug → 404.
- Preview: 3/hour per IP (env `PREVIEW_LIMIT_PER_HOUR`).

## Review Focus
1. Username with different case (`TorValds`) → resolves / "Did you mean" — test in github.service (404 path).
2. User with 0 repos → READY portfolio with empty projects — test in generation pipeline (mock GitHub).
3. Another creator's token on PATCH /portfolios/me can only ever touch their own doc; admin route with creator token → 403 — API test.
4. AI provider down (no keys) → descriptions still filled by local writer — score/ai unit test.
5. Sync after manual edit keeps the edit — merge unit test.

---

### Task 1: Core (Tanush) — config, models, utils, middlewares, github.service, generation + SSE, sync
- [ ] env/db (memory fallback + autoseed), models, ApiError/asyncHandler/error middleware, auth middleware, crypto (AES-256-GCM)
- [ ] github.service: single `ghFetch` door (ETag, quota record, call counter); getProfile, listRepos (paginated, cap 300), getReadme, getContributions (GraphQL)
- [ ] generation.service + SSE, sync.service + `mergeProjects` (unit-tested)
- [ ] Commit

### Task 2: AI + Scoring + PDF (tanishatayal06)
- [ ] score.service (pure, unit-tested with fork/archived/sample repos), readme cleaner
- [ ] ai.service provider chain + Zod; prompts/*.md; pdf.service (pdfkit, 1 page, links)
- [ ] Commit

### Task 3: Templates + public page (Tanyagoyal14)
- [ ] Minimal / Bento / Terminal templates sharing `(data, theme)` props; charts (donut, heatmap)
- [ ] `/u/[slug]` ISR + metadata + `opengraph-image`, `sitemap.js`, `/preview/[username]`, public routes on server
- [ ] Commit

### Task 4: Auth + Editor (codermalik9119-ui)
- [ ] server auth routes (register/login/me/GitHub OAuth with state), validators
- [ ] client login/signup, auth context, `/app/editor` (panels, reorder, hide, custom projects, sections, theme, autosave, undo, device preview), `/app/generate`
- [ ] Commit

### Task 5: Landing, dashboard, analytics, admin (sumit-chaudhary11)
- [ ] server analytics + admin + templates routes, seed script, swagger
- [ ] client landing, `/app`, `/app/templates`, `/app/analytics`, `/admin`
- [ ] Commit

### Task 6: Verify
- [ ] `npm install && npm run build && npm test`; boot with mock GitHub; curl every endpoint.
