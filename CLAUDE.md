# CLAUDE.md — Panogram operating protocols

Spatial social platform for immersive media (panoramic / 360° / 180°). The *why* —
wedge, metric tree, monetization, roadmap — lives in **[docs/VISION.md](docs/VISION.md)**.
This file is the **how**: the rules any agent or contributor must follow. Read it before
editing.

> **Next.js 16, not the one you know.** Breaking changes vs. older training data: `cookies()`
> is async, `middleware`→`proxy`, App Router specifics. When unsure, check
> `node_modules/next/dist/` or the Next 16 docs — don't assume older APIs.

## Commands
- `npm run dev` — local dev (http://localhost:3000)
- `npm run build` — production build + typecheck (run before committing non-trivial changes)
- `npm run lint` — eslint
- `npm test` — vitest: the pure-logic tests (`src/**/*.test.ts`), which double as the reel's specification
- `supabase db push` — apply new migrations to the live DB (deploys to production — get explicit OK)

## Commit conventions
- Concise imperative subject; short body covering *what* changed and *why*.
- **Never** add `Co-authored-by:` trailers, `Generated with Claude`, or any AI/tool
  attribution. Commits are authored by the human, full stop.

## Protocols (these are hard rules)

**1. Secrets never leave the machine.**
- Real secrets live only in `.env.local` (gitignored) and the macOS keychain. Only `.env.example`
  (placeholders) is committed.
- Never paste a key into code, a doc, or any committed file. Never echo secret *values* to output —
  mask them. The pre-commit hook scans for tokens; do not bypass it to commit a secret.

**2. Supabase account isolation is sacred.**
- `.envrc` (direnv) exports `SUPABASE_ACCESS_TOKEN` from the keychain (`panogram-supabase`), locking
  every `supabase` command in this folder to the **panogram** account. Never defeat this, never run a
  remote `supabase` command with a different token, never hardcode another project's ref.
- This machine also hosts `~/Sites/sedulous` and `~/Sites/shotgundetour` on **different** Supabase
  accounts. Writing to the wrong DB is the worst mistake you can make here. If the keychain entry is
  missing the token is empty and commands fail safely — that is by design; do not "fix" it by logging
  in globally.

**3. Four Supabase clients — use the right one.**
| Client | File | Key | Use |
|---|---|---|---|
| `getSupabase()` | `lib/supabase.ts` | publishable | anon reads, RLS-gated |
| `getSupabaseAdmin()` | `lib/supabase.ts` | **secret** | server-only writes that bypass RLS (telemetry). **NEVER import into a Client Component.** |
| `supabaseServer()` | `lib/supabase-server.ts` | publishable | SSR/route reads as the signed-in user (cookies) |
| `browserSupabase()` | `lib/supabase-browser.ts` | publishable | client session: auth, authed reads/writes |
- `SUPABASE_SECRET_KEY` has **no** `NEXT_PUBLIC_` prefix on purpose — it must never enter the browser
  bundle. `lib/email.ts` is `import "server-only"` for the same reason. Browser vars use `NEXT_PUBLIC_`.

**4. RLS is the security boundary, not the app.**
- Every new table ships with `enable row level security` + explicit policies **in the same migration**.
  Public-read social model; writes gated to `auth.uid()`. The `events` table is server-write-only
  (no public policies; admin-read via `is_admin()`).
- Migrations: `supabase migration new <name>` → write SQL → `supabase db push`. **Never edit an
  already-applied migration** — add a new one. `db push` is a production deploy: get explicit approval.

**5. Storage writes are authenticated-only.**
- The `panoramas` bucket is public-read, **authenticated-write**. Don't loosen the upload policy back
  to anon.

**6. Styling = the hand-written spatial system. No Tailwind, no UI kit.**
- All styles live in `src/app/globals.css` (CSS variables + a "spatial OS" design language: void
  background, glass depth, HUD motifs, brand gradient, Space Grotesk + Inter). Match the existing
  tokens and class conventions. Do not introduce Tailwind or a component library.

**7. The 360 viewer is client-only.**
- Photo Sphere Viewer / three.js touch `window`/WebGL — they must load via `dynamic(..., { ssr:false })`
  (see `components/PanoViewer.tsx`). Never import them so they run during SSR.

**8. Telemetry is the product's nervous system.**
- User actions call `track(eventName, …)` (`lib/telemetry.ts`) → `/api/events` → `events` table →
  `/admin` dashboard. New meaningful interactions should emit an event; keep the name vocabulary in
  sync with the init migration's comment block.

**9. The safety rail is inviolable (annotation layer).**
- Anything a life hangs from — rappel stations, anchors, "climbable" cracks — **never renders as
  authoritative**. `is_safety_critical` rows and all `source='ai'` annotations display dashed-amber
  *unverified* until confirmed sightings exist. Never bypass this styling; never ship
  "attempt this" framing (observations, not endorsements). This rule outranks engagement.
- Cultural/indigenous significance surfaces only as *attributed pointers* naming the specific
  nation, linking out — never paraphrased sacred stories.

**10. AI tagging is bring-your-own-key.**
- `/api/annotate` runs on the **caller's** Anthropic key, sent per-request from the browser
  (localStorage only). Never log, store, or echo a user's key — it is used for exactly one upstream
  call. `ANTHROPIC_API_KEY` in `.env.local` is the server fallback and is **admin-only** (it spends
  the owner's money); it has no `NEXT_PUBLIC_` prefix on purpose.
- AI-proposed rows insert **as the requesting user** (`author_id = auth.uid()`, `source='ai'`) via
  the RLS-gated client — never via the admin client.
- Claude **Max subscriptions cannot back this route** (consumer auth only works in Anthropic's own
  surfaces). The founder path is tagging locally *through Claude Code itself*: open the pano in a
  session, have Claude propose tags, insert them through the normal authed flow.

## Review checklist (before commit / PR)
- [ ] New table → RLS enabled + policies in the migration?
- [ ] No `getSupabaseAdmin` / `SUPABASE_SECRET_KEY` / `lib/email` / `ANTHROPIC_API_KEY` /
      `lib/reproject` import or reference in a `"use client"` file?
- [ ] No secret value in any committed file (hook should pass without `--no-verify`)?
- [ ] `npm run build` green?
- [ ] New user action emits a `track()` event where it matters?
- [ ] Safety-critical or `source='ai'` annotations still render *unverified* (protocol 9)?
- [ ] No code path logs or persists a user-supplied API key (protocol 10)?

## Map
- `src/app/` — routes: `page.tsx` (shell), `admin/` (data room), `auth/callback/`, `api/{events,annotate,report,moderation,test-email}/`
- `src/components/` — `Nav`, `Feed`, `PostCard`, `Immersive`+`PanoViewer*` (viewer + draw tool + sightings + sun layer), `Upload`, `AuthSheet`
- `src/lib/` — supabase clients, `db.ts` (live-DB data access), `email.ts`, `telemetry.ts`, `types.ts`, `mock.ts`,
  `sun.ts` (deterministic sun layer), `exif.ts` (capture-geo extraction), `reproject.ts` (server-only equirect↔rectilinear for AI tagging)
- `src/lib/reel/` — the reel engine, pure (no map, DOM or React): route → track → beats → timeline →
  `frame(t)`. Read its `README.md` before changing it. `src/components/reel/` draws a frame (`TripReel`)
- `src/components/studio/` — the Studio (trip editor): full-bleed map, floating panels, one Zustand store
  (`useStudio`), network calls in `useStudioActions`; `photo-edit.ts` (pure photo moves),
  `route-drop.ts` + `useRouteDrop` (drop a route anywhere). Entry point: `src/components/TripStudio.tsx`
- `src/lib/` (trips) — `trip-poi.ts` (trip marker types, which are safety-critical), `trip-media.ts`
  (the only storage calls for trips), `pin-label.ts` (map pin words, "unverified" mark), `brand.ts`
  (the deployment's brand, from `NEXT_PUBLIC_BRAND_*`, build-time)
- `src/app/lab/` — dev-only pages (`/lab/studio`, `/lab/reel`, `/lab/climb` spike); 404 in production
- `docs/decisions/` — one short file per design decision (what, why, what was rejected)
- `src/proxy.ts` — session refresh (Next 16 "proxy", formerly middleware)
- `supabase/migrations/` — schema + RLS (source of truth for the DB)
- `docs/VISION.md` — product thesis · `.githooks/` — secret-scan pre-commit

## Recipes (reel and Studio)
- **Add a marker type**: one entry in `TRIP_POI` in `src/lib/trip-poi.ts` (label, `safetyCritical`).
  Menus, labels and the safety styling all derive from it. Do not add it to `POI` in `types.ts`
  (that list is shared with annotations, whose DB column has a CHECK).
- **Add an automatic caption**: in `autoBeats` in `src/lib/reel/beats.ts`, plus a test in
  `beats.test.ts`. Only say what the track or the editor's choices prove (see the reel README).
- **Add a story**: a new `ReelStory` in `src/lib/reel/types.ts`, its light in `sky.ts`
  (`todForStory`), and a choice in `StoryPrompt.tsx` (and in the Story pills in `ReelLook.tsx`).
- **Change the overlay**: `src/components/reel/ReelOverlay.tsx` and the `.reel-*` block in
  `globals.css`. Keep the "unverified" mark whole and visible (protocol 9).

## Setup (new clone)
`cp .env.example .env.local` → fill keys → `git config core.hooksPath .githooks` →
`supabase link --project-ref <ref>` → `supabase db push` → `npm run dev`.

<!-- shipmate:deploy-card — generated by skills/deploy/bin/deploy-card.sh; refresh with --write, verify with --check -->
## Deploy (shipmate)
- Production = push to `main` on `origin` (`dapinitial/panogram`) — a push publishes (deploy_on_push).
- Only push target: `origin`. After pushing, `git status -sb` must show no "ahead" before claiming a deploy.
- DigitalOcean app: `panogram` · https://panogram-fxfju.ondigitalocean.app (named in `.do/app.yaml`)
- Voice: "roll back panogram, confirm" reverts to the previous deployment; "status" reports the phase.
<!-- /shipmate:deploy-card -->
