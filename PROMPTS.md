# PROMPTS.md: key prompts used to build FolioForge (in order)

| # | Prompt (summary) | What it produced |
|---|---|---|
| 1 | "Read PS-01 fully. Propose a system design: MERN monorepo with Next.js, all P0/P1 features, equal split for 5 members. Ask questions before building." | Design decisions: Next.js App Router + Express, npm workspaces, AI chain with fallback, in-memory Mongo fallback |
| 2 | "Write SPEC.md / plan: data models, API list, page list, score formula, rules copied verbatim from the PS." | `docs/superpowers/plans/2026-12-09-folioforge.md` |
| 3 | "Write Mongoose models for users, snapshots (TTL on expiresAt), portfolios (editable `{value,isEdited}` fields), generations, events (TTL 180d), apiquotas, templates." | `server/src/models/*` |
| 4 | "Write github.service.js as the ONLY door to GitHub: native fetch, If-None-Match ETags, per-job call counter, record x-ratelimit headers to ApiQuota, typed errors for 404 (+'did you mean' via search) and 403 rate limit with reset minutes. Paginate repos 100/page, cap 300." | `server/src/services/github.service.js` |
| 5 | "Implement score.service.js exactly as the formula in SPEC.md. Pure functions, no I/O. Unit tests with a fork, an archived repo and the PS example table." | `score.service.js`, `test/score.test.js` |
| 6 | "ai.service.js: one batched call for 6 projects + bio. Gemini JSON mode → Groq JSON mode → local writer. Validate each project with Zod {description≤220, tags 1..5}; retry once; per-item fallback; never include HTML; trim READMEs; mark non-English/no-README as low confidence." | `ai.service.js`, `prompts/*.md`, `test/ai.test.js` |
| 7 | "generation.service.js: pipeline FETCH_PROFILE → FETCH_REPOS → pre-score → READMEs for top 12 → contributions → AI → BUILD. Snapshot within TTL = zero GitHub calls. Emit SSE events with replay. Job lock per user." | `generation.service.js`, `utils/jobs.js`, `utils/sse.js` |
| 8 | "Pure mergeProjects(existing, incoming): keep isEdited fields, new repos to bottom hidden unless top 6, deleted repos marked missing, custom untouched. Tests." | `merge.service.js`, `test/merge.test.js` |
| 9 | "pdfkit one-page ATS resume: single column, Helvetica, clickable links, measure blocks with heightOfString and skip overflow. Test asserts exactly one /Type /Page." | `pdf.service.js`, `test/pdf.test.js` |
| 10 | "Controllers + routes for every endpoint in PS §10 with Zod validation, ownership checks (PATCH /portfolios/:id → 403), 404 for unpublished slugs, slug 409 with 3 suggestions, sync 429 cooldown and 409 lock." | `controllers/*`, `routes/index.js`, `validators/index.js` |
| 11 | "Seed: admin, 3 creators with published portfolios on different templates, analytics events, generation logs, quota samples. Fully offline." | `scripts/seed.js` |
| 12 | "Design system for the app shell: dark developer-premium (#0B0D12, #151922, indigo #4F46E5, lime #A3E635), skeletons, empty and error states, toasts, responsive to 360px." | `client/app/globals.css`, `components/ui/*` |
| 13 | "Three templates with the same (data, preview) props: Minimal (serif, editorial), Bento (grid cards, gradients, stats), Terminal (monospace, typed hero). Use container queries so the editor's mobile frame is responsive." | `components/templates/*` |
| 14 | "Public page /u/[slug]: server component + ISR revalidate 60, generateMetadata, next/og OG card, sitemap.js, JSON-LD, client view tracker with dedupe." | `app/u/[slug]/*`, `app/sitemap.js` |
| 15 | "Editor: left panels (Profile, Projects, Sections, Theme), right live preview with desktop/mobile device frames, native drag-reorder, autosave (debounced PATCH) with Saved ✓, undo stack, slug check + publish." | `app/app/editor/page.js`, `components/editor/*` |
| 16 | "Generation page that reads SSE via fetch (Authorization header) and shows a checklist with spinner → tick, elapsed per step, GitHub calls and cache hits at the end." | `app/app/generate/page.js`, `lib/api.js` |
| 17 | "Admin dashboard: KPIs, quota line chart, AI provider bars, paginated generation log / portfolios / users, takedown modal with required reason, template toggles." | `app/admin/page.js`, `admin.controller.js` |
| 18 | "Swagger/OpenAPI spec covering every endpoint, with Authorize for the Bearer token." | `server/src/docs/openapi.js` |
