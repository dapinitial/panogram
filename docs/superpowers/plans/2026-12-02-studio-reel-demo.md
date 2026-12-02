# Studio Reel — Plan 1 of 4: to the demo point — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From `/studio`, an editor picks a trip, switches to Reel, sets the look, adds markers with captions and photos, scrubs a timeline, and sees the night-climb reel play — with no database migration.

**Architecture:** The spike's single file becomes pure functions in `src/lib/reel/` (track maths, sky, beats, timeline) that return one typed `ReelFrame` per instant, and a thin Mapbox renderer in `src/components/reel/` that only draws frames. The Studio is rebuilt as a shell of small components over one Zustand store; the existing fly-by player (`TripGlobe`) and the embed are untouched.

**Tech Stack:** Next.js 16.2.9 (App Router), React 19.2.4, Mapbox GL JS 3.29, Supabase JS (browser client, RLS), TypeScript strict. New: `zustand` (runtime), `vitest` (dev).

**Spec:** `docs/superpowers/specs/2026-12-02-studio-reel-mode-design.md` — read it first. This plan covers its "Order of work" steps 1–3 plus the opening levels, the real sun from a typed date and times, the summit moment, route drag-and-drop and branding.

**Not in this plan** (each gets its own plan after the demo): Plan 2 — embed `?view=reel`, wide and clean layouts, real pace from GPX timestamps. Plan 3 — the migration (storage rules, unlisted trips, share codes), share page, Duplicate trip, real file deletion. Plan 4 — export script, attach and download video, `<panogram-reel>` element, Shopify section, spike removal.

**Reference code (already in the repo, uncommitted until Task 0):** `src/components/ClimbReelImpl.tsx` (the working spike: constants, Mapbox style, sky keyframes, camera poses, HUD) and `src/components/StudioMock.tsx` with its `.sm-*` block in `src/app/globals.css` (the approved look of the Studio shell). Port from them; do not re-derive.

## Global Constraints

- Read `CLAUDE.md`. Its protocols are hard rules. The ones this plan touches:
  - All styles in `src/app/globals.css`, existing tokens, no Tailwind, no UI kit.
  - Mapbox loads client-only through `dynamic(..., { ssr: false })`.
  - Browser code uses `browserSupabase()` only. Never import `getSupabaseAdmin`, `lib/email` or `lib/reproject` into a `"use client"` file.
  - **No migration and no `supabase` command in this plan.** No schema change of any kind.
  - Storage writes only as a signed-in user. Never overwrite or delete a stored file in this plan: every upload gets a fresh random name; "remove" only drops the reference.
  - Safety rail (protocol 9): a marker whose type is safety-critical renders dashed-amber with the word "unverified" everywhere, including the reel. No "attempt this" wording.
  - New user actions emit `track()` events; add the names to the union in `src/lib/telemetry.ts`.
- Next.js 16: when unsure of an API, check `node_modules/next/dist/`.
- Nothing is shown in a reel that nobody entered and the track does not prove (spec, Anti-goals): no clock without times, no "Summit" without a Summit marker at the high point, no night without a chosen story or a real date and times.
- The existing fly-by must behave exactly as before: `TripGlobe`'s props and `/embed/[slug]` are not changed, and `fly.reel` is ignored by `src/lib/fly-tour.ts`.
- Every Studio guard that exists today survives: unsaved-changes prompt before switching trip or leaving, `beforeunload`, error toast, LIVE warning before delete and before unpublish, no self-revoke, confirm before revoking an editor, Stop for a running flight.
- Reel constants keep the spike's values unless a task says otherwise: title 3 s, descent 3 s, climb 40 s, outro 6 s; accent default `#c8ff5c`; headlamp colour `#fff1c2`; terrain exaggeration 1.3.
- Code shape (spec, "How the code is written"): pure logic in `src/lib/reel/` with no map, DOM or React; one job per file, about 200 lines at most; comments say why; one source of truth per list.
- Work on branch `studio-reel`. Commit messages: concise imperative subject, short body. **Never** add `Co-authored-by`, "Generated with" or any AI attribution. **Never push** (a push to `main` deploys).
- After each task: `npm test` and `npx tsc --noEmit` are clean, and `npx eslint <every file the task created or changed>` reports nothing. (`npm run lint` on the whole repo has 28 problems in older files that this plan does not touch; a task must not add to them.) After Tasks 6, 8, 9, 11 and 12 also `npm run build`.
- Browser checks: use `/lab/reel` and `/lab/studio` (dev-only pages, no sign-in). `/studio` itself needs an editor's sign-in, which only David has; never work around it. A check you could not run is listed as "not verified in a browser" in your report, never claimed.

## Review Focus

1. **A route the reel cannot use** — no elevation on any point, fewer than two points, or a flat route (top equals start). Expected: `buildTrack` returns `null`, the Reel view explains why in plain words, nothing divides by zero. (Task 2, Task 9)
2. **Photos without a usable position** — no GPS, a PNG or HEIC, more than 8 on one marker, or a position 5 km from the route. Expected: the photo lands in the Unplaced tray, never crashes, never silently disappears; GPS is read from the original file before it is resized. (Task 11)
3. **Half-entered or odd times** — only one of the two clocks filled, a top-out time earlier than the start (an overnight climb), a date with no clocks. Expected: no clock and no real-sun sky unless date and both clocks are present; an overnight climb counts forward across midnight; never `NaN` on screen. (Task 3)
4. **Crowded markers** — two markers at the same point, a marker at the very start or the very top, markers 30 m apart each with photos. Expected: photo holds play one after another, no two cards on screen, total length is the sum, the Studio warns past 90 s. (Task 5)
5. **Trips saved by the old Studio** — `fly` with no `reel`, markers with no `caption` or `photos`, a `poiType` the code does not know. Expected: defaults apply, the Reel view asks for a story, an unknown type renders as "Point of interest", and the fly-by plays as before. (Task 1, Task 7)

---

### Task 0: Branch and baseline

**Files:** none created.

- [ ] **Step 1:** `git switch -c studio-reel`
- [ ] **Step 2:** Add `public/lab/` and `scripts/reel-export.spike.mjs` to `.git/info/exclude` (a client's logo used only by the mockup, and a capture script with a machine-specific path; neither is committed). Do not touch `scripts/set-admin-key.sh` (not part of this work).
- [ ] **Step 3:** Commit the spike, the mockup and the spec as the baseline so later tasks can read them:

```bash
git add docs/superpowers src/app/lab src/components/ClimbReel.tsx src/components/ClimbReelImpl.tsx src/components/StudioMock.tsx src/app/globals.css
git commit -m "Add the night-climb reel spike, the Studio layout mockup and the reel design" -m "Dev-only throwaways (both 404 in production) plus the approved design and plan they led to."
```

- [ ] **Step 4:** `npm run build` passes. This is the baseline.

---

### Task 1: Test tooling, trip marker types, reel types

**Files:**
- Modify: `package.json` (add `"test": "vitest run"`; dev dependency `vitest`; dependency `zustand`)
- Create: `vitest.config.ts` (include `src/**/*.test.ts`, alias `@` → `./src`, environment `node`)
- Create: `src/lib/trip-poi.ts`, `src/lib/trip-poi.test.ts`
- Create: `src/lib/reel/types.ts`
- Modify: `src/lib/db.ts` (types only), `src/components/TripGlobeImpl.tsx` (label lookup only)

**Interfaces — Produces:**

```ts
// src/lib/trip-poi.ts
export type TripPoiType = PoiType | "toilet" | "climb_start" | "register" | "meetup";
export const TRIP_POI: Record<TripPoiType, { label: string; safetyCritical: boolean }>;
//  toilet "Toilet" false · climb_start "Start of climb" false · register "Summit register" false · meetup "Emergency meetup" TRUE
export function tripPoi(type: string): { label: string; safetyCritical: boolean }; // unknown → TRIP_POI.other

// src/lib/db.ts
export type TripMarker = { lat: number; lng: number; label: string; poiType: TripPoiType; caption?: string; photos?: string[] };
// Trip.markers, TripRow.markers and TripInput.markers become TripMarker[]. FlyConfig gains `reel?: ReelConfig`.

// src/lib/reel/types.ts
export type ReelStory = "alpine-start" | "day";
export type ReelConfig = {
  story?: ReelStory; span?: "to-high-point" | "full";
  date?: string; startClock?: string; summitClock?: string; utcOffsetMin?: number;
  weather?: "clear" | "snow" | "rain"; units?: "imperial" | "metric" | "both";
  headlamps?: boolean; autoBeats?: boolean; kicker?: string;
  opening?: IntroLevel; summitMoment?: boolean; confetti?: boolean;
  unplacedPhotos?: string[];
};
export const REEL_DEFAULTS = { span: "to-high-point", weather: "clear", units: "both", headlamps: true, autoBeats: true, opening: "area", summitMoment: true, confetti: false } as const;
export const MAX_PHOTOS_PER_MARKER = 8;
```

`ReelFrame`, `Beat`, `Track` and `Timeline` are added to `types.ts` by the tasks that define them.

- [ ] **Step 1: Install and configure.** `npm i zustand && npm i -D vitest`; add the script and `vitest.config.ts`.
- [ ] **Step 2: Write the failing test** `src/lib/trip-poi.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { POI } from "@/lib/types";
import { TRIP_POI, tripPoi } from "@/lib/trip-poi";

describe("TRIP_POI", () => {
  it("contains every annotation type unchanged", () => {
    for (const k of Object.keys(POI) as (keyof typeof POI)[]) expect(TRIP_POI[k]).toEqual(POI[k]);
  });
  it("adds the four trip-only types", () => {
    expect(TRIP_POI.toilet.label).toBe("Toilet");
    expect(TRIP_POI.climb_start.label).toBe("Start of climb");
    expect(TRIP_POI.register.label).toBe("Summit register");
    expect(TRIP_POI.meetup).toEqual({ label: "Emergency meetup", safetyCritical: true });
  });
  it("does not widen the annotation list", () => expect("toilet" in POI).toBe(false));
  it("falls back for a type it does not know", () => expect(tripPoi("heliport")).toEqual(TRIP_POI.other));
});
```

- [ ] **Step 3:** `npm test` → FAIL (module not found).
- [ ] **Step 4: Implement** `trip-poi.ts` (spread `POI`, add four), `reel/types.ts`, and the `db.ts` type changes. In `TripGlobeImpl.tsx` replace each `POI[m.poiType]` lookup with `tripPoi(m.poiType)` and widen its marker prop type to `TripMarker[]`; `TripGlobe.tsx`'s prop type follows. No behaviour change. `src/components/TripStudio.tsx` (rewritten in Task 8) may need type-only edits to keep `tsc` clean now that trip markers are `TripMarker`; make only those.
- [ ] **Step 5:** `npm test` PASS; `npx tsc --noEmit` clean; `npm run lint` clean.
- [ ] **Step 6: Commit** — "Add test tooling, trip marker types and the reel settings type".

---

### Task 2: Track maths

**Files:** Create `src/lib/reel/track.ts`, `src/lib/reel/track.test.ts`, `src/lib/reel/fixtures.ts`

**Interfaces — Consumes:** `MapRoutePoint` (`db.ts`), `distanceM`, `bearingBetween` (`geo.ts`).
**Produces:**

```ts
export type TrackPoint = { lat: number; lng: number; eleM: number };
export type Track = { points: TrackPoint[]; cumM: number[]; totalM: number; startEleM: number; topEleM: number };
export function buildTrack(route: MapRoutePoint[][], span: "to-high-point" | "full"): Track | null;
export function pointAt(track: Track, distM: number): TrackPoint;            // clamped, linear between points
export function slopeDegAt(track: Track, distM: number, windowM?: number): number; // default 120, average grade as an angle
export function crossings(track: Track, stepM?: number): { p: number; eleM: number; lat: number; lng: number }[]; // default 500
export function steepest(track: Track, windowM?: number): { p: number; grade: number }; // default 400, scanned every 50 m
export function gainShareAtHalf(track: Track): number;                       // 0..1
export function nearestOnTrack(track: Track, lat: number, lng: number): { p: number; distM: number };
export function headingAt(track: Track, p: number): number;                  // degrees, smoothed and unwrapped, as the spike's bearingAt

// fixtures.ts
export function rampRoute(opts?: { points?: number; stepM?: number; startEle?: number; topEle?: number }): MapRoutePoint[][];
// default: 101 points due north from (19, -97), 100 m apart, climbing evenly 3000 → 5000 m
```

Rules: segments are joined in order. `to-high-point` cuts the path at its highest point. Points with `ele === null` take the previous point's elevation; if every point is null the result is `null`. `null` also for fewer than two points or `topEleM - startEleM < 1`. `crossings` uses the spike's bounds: first line is `ceil((start + 150) / 500) * 500`, last is below `top - 100`.

- [ ] **Step 1: Write the failing tests** (`track.test.ts`):

```ts
const t = buildTrack(rampRoute(), "to-high-point")!;
it("measures the ramp", () => { expect(t.totalM).toBeGreaterThan(9950); expect(t.totalM).toBeLessThan(10050); expect(t.startEleM).toBe(3000); expect(t.topEleM).toBe(5000); });
it("interpolates a point", () => expect(pointAt(t, t.totalM / 2).eleM).toBeCloseTo(4000, 0));
it("clamps outside the route", () => { expect(pointAt(t, -5).eleM).toBe(3000); expect(pointAt(t, 1e9).eleM).toBe(5000); });
it("reads the slope as an angle", () => expect(slopeDegAt(t, 5000)).toBeCloseTo(11.3, 0)); // atan(2000 / 10000)
it("finds the 500 m lines", () => expect(crossings(t).map((c) => c.eleM)).toEqual([3500, 4000, 4500]));
it("puts a crossing where it is", () => expect(crossings(t)[1].p).toBeCloseTo(0.5, 2));
it("knows half the distance is half this climb", () => expect(gainShareAtHalf(t)).toBeCloseTo(0.5, 2));
it("projects a nearby point onto the route", () => { const r = nearestOnTrack(t, pointAt(t, 2500).lat, -97.0005); expect(r.p).toBeCloseTo(0.25, 2); expect(r.distM).toBeGreaterThan(40); expect(r.distM).toBeLessThan(70); });
it("cuts at the high point", () => { const upDown = [[...rampRoute()[0], ...rampRoute()[0].slice().reverse()]]; expect(buildTrack(upDown, "to-high-point")!.totalM).toBeLessThan(10050); expect(buildTrack(upDown, "full")!.totalM).toBeGreaterThan(19900); });
it("joins segments in order", () => { const r = rampRoute()[0]; expect(buildTrack([r.slice(0, 50), r.slice(50)], "full")!.topEleM).toBe(5000); });
// Review Focus 1
it("refuses a route with no elevation", () => expect(buildTrack([rampRoute()[0].map((p) => ({ ...p, ele: null }))], "full")).toBeNull());
it("refuses a flat route", () => expect(buildTrack(rampRoute({ startEle: 100, topEle: 100 }), "full")).toBeNull());
it("refuses a single point", () => expect(buildTrack([[rampRoute()[0][0]]], "full")).toBeNull());
it("fills a missing elevation from the point before", () => { const r = rampRoute()[0].map((p, i) => (i === 10 ? { ...p, ele: null } : p)); expect(buildTrack([r], "full")!.points[10].eleM).toBe(r[9].ele); });
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implement** `fixtures.ts` and `track.ts`. `headingAt` ports the spike's smoothed, unwrapped bearing table (`bearingAt` in `ClimbReelImpl.tsx`), including facing the summit until near the top.
- [ ] **Step 4:** `npm test` PASS.
- [ ] **Step 5: Commit** — "Add the reel's track maths".

---

### Task 3: Sky, clock and the real sun

**Files:** Create `src/lib/reel/sky.ts`, `src/lib/reel/clock.ts`, `src/lib/reel/sky.test.ts`, `src/lib/reel/clock.test.ts`

**Interfaces — Consumes:** `sunPosition` (`src/lib/sun.ts`, azimuth and altitude in radians), `ReelConfig`.
**Produces:**

```ts
// sky.ts
export type Sky = { horizon: RGB; high: RGB; space: RGB; stars: number; shadow: RGB; highlight: RGB; relief: number; tintOpacity: number; ramp: [RGB, RGB, RGB, RGB] };
export function skyAt(tod: number): Sky;               // tod 0 night · 0.5 blue hour · 0.8 alpenglow · 1 day; the spike's SKY table and kf()
export function todForStory(story: ReelStory, p: number): number;   // "day" → 1; "alpine-start" → the spike's todOf(p)
export function todFromSunAltitude(deg: number): number; // ≤-12 → 0 · -6 → 0.5 · 0 → 0.8 · ≥8 → 1, linear between
// clock.ts
export function hasTimes(cfg: ReelConfig): boolean;                       // date-independent: both clocks parse as HH:MM
export function hasRealDay(cfg: ReelConfig): boolean;                     // hasTimes && a valid YYYY-MM-DD date
export function minutesAt(cfg: ReelConfig, u: number): number | null;     // minutes after local midnight of the start day, 0..1 through the climb; may exceed 1440
export function clockLabel(cfg: ReelConfig, u: number): string | null;    // "1:00 AM"; minutes rounded down
export function instantAt(cfg: ReelConfig, u: number, lng: number): Date | null; // UTC instant; offset = cfg.utcOffsetMin ?? Math.round(lng / 15) * 60
```

`u` is the route's progress (0..1), so the clock pauses while the climb holds for photos. The default time zone is a guess from longitude; the Studio shows it and lets the editor correct it (Task 9).

- [ ] **Step 1: Write the failing tests:**

```ts
// clock.test.ts
const cfg = { date: "2026-07-14", startClock: "01:00", summitClock: "07:05" };
it("labels the start and the top", () => { expect(clockLabel(cfg, 0)).toBe("1:00 AM"); expect(clockLabel(cfg, 1)).toBe("7:05 AM"); });
it("runs evenly between", () => expect(clockLabel(cfg, 0.5)).toBe("4:02 AM"));
it("turns local time into an instant from the longitude", () => expect(instantAt(cfg, 0, -97.27)!.toISOString()).toBe("2026-07-14T07:00:00.000Z"));
it("uses the editor's time zone when given", () => expect(instantAt({ ...cfg, utcOffsetMin: -300 }, 0, -97.27)!.toISOString()).toBe("2026-07-14T06:00:00.000Z"));
// Review Focus 3
it("counts an overnight climb forward", () => { const o = { startClock: "22:00", summitClock: "04:00" }; expect(minutesAt(o, 1)).toBe(1680); expect(clockLabel(o, 0.5)).toBe("1:00 AM"); });
it("shows no clock with one time missing", () => { expect(hasTimes({ startClock: "01:00" })).toBe(false); expect(clockLabel({ startClock: "01:00" }, 0.3)).toBeNull(); });
it("has no real day without a date", () => { expect(hasRealDay({ startClock: "01:00", summitClock: "07:05" })).toBe(false); expect(instantAt({ startClock: "01:00", summitClock: "07:05" }, 0, 0)).toBeNull(); });
it("rejects nonsense", () => { expect(hasTimes({ startClock: "25:99", summitClock: "07:05" })).toBe(false); expect(hasRealDay({ ...cfg, date: "tomorrow" })).toBe(false); });
// sky.test.ts
it("maps the sun's height to time of day", () => { expect(todFromSunAltitude(-20)).toBe(0); expect(todFromSunAltitude(-6)).toBeCloseTo(0.5); expect(todFromSunAltitude(0)).toBeCloseTo(0.8); expect(todFromSunAltitude(30)).toBe(1); expect(todFromSunAltitude(-9)).toBeCloseTo(0.25); });
it("keeps a day story in daylight", () => expect(todForStory("day", 0.1)).toBe(1));
it("starts an alpine start at night and ends in day", () => { expect(todForStory("alpine-start", 0)).toBe(0); expect(todForStory("alpine-start", 1)).toBeGreaterThan(0.8); });
it("has stars only at night", () => { expect(skyAt(0).stars).toBeGreaterThan(0); expect(skyAt(1).stars).toBe(0); });
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implement.** Port `SKY`, `RAMP_AT`, `kf` and `todOf` from `ClimbReelImpl.tsx` unchanged into `sky.ts`.
- [ ] **Step 4:** `npm test` PASS.
- [ ] **Step 5: Commit** — "Add the reel's sky keyframes, clock and real-sun mapping".

---

### Task 4: Beats

**Files:** Create `src/lib/reel/beats.ts`, `src/lib/reel/beats.test.ts`; extend `src/lib/reel/types.ts`

**Interfaces — Consumes:** `Track` functions (Task 2), `TripMarker`, `tripPoi` (Task 1), `ReelConfig`.
**Produces:**

```ts
export type BeatKind = "milestone" | "label" | "landmark" | "caption" | "photo";
export type Beat = {
  id: string; kind: BeatKind; p: number;            // p is 1 for landmarks (they have no place on the route)
  text: string; auto: boolean;
  markerIndex?: number; photos?: string[]; unverified?: boolean; lat?: number; lng?: number;
};
export const ON_ROUTE_M = 150;
export function buildBeats(track: Track, markers: TripMarker[], cfg: ReelConfig, opts: { nightStart: boolean; firstLightP: number | null }): Beat[]; // sorted by p
export function milestoneText(eleM: number, units: "imperial" | "metric" | "both"): string; // "4,000 M · 13,123 FT" | "13,123 FT" | "4,000 M"
```

Rules (from the spec, sections 3 and 4):
- A marker within 150 m of the route makes a `label` beat at its projected `p`; farther away it makes a `landmark`. Either carries `unverified: true` when its type is safety-critical.
- An on-route marker with a `caption` also makes a `caption` beat (`auto: false`); with `photos` also a `photo` beat. A landmark's caption and photos are ignored.
- With `autoBeats` on: a `milestone` per 500 m crossing; captions "Headlamps on" at `p = 0.01` (only when `opts.nightStart` and `headlamps` is not false), "Halfway by distance · N% of the climb done" at 0.5 (left out when `span` is `full`), "Steepest stretch · N% grade", "First light" at `opts.firstLightP` (only when not null), and at 0.985 **"Summit" if a marker of type `summit` lies within 150 m of the route's top, otherwise "High point"**.
- A marker's caption wins: an automatic caption within 0.075 of a marker caption is dropped.

- [ ] **Step 1: Write the failing tests:**

```ts
const t = buildTrack(rampRoute(), "to-high-point")!;
const at = (p: number, extra: Partial<TripMarker> = {}): TripMarker => { const q = pointAt(t, p * t.totalM); return { lat: q.lat, lng: q.lng, label: "Hut", poiType: "camp", ...extra }; };
const night = { nightStart: true, firstLightP: 0.71 };
const texts = (b: Beat[], kind: BeatKind) => b.filter((x) => x.kind === kind).map((x) => x.text);

it("makes automatic milestones and captions", () => { const b = buildBeats(t, [], {}, night); expect(texts(b, "milestone")).toEqual(["3,500 M · 11,483 FT", "4,000 M · 13,123 FT", "4,500 M · 14,764 FT"]); expect(new Set(texts(b, "caption"))).toEqual(new Set(["Headlamps on", "Halfway by distance · 50% of the climb done", "Steepest stretch · 20% grade", "First light", "High point"])); });
it("says Summit only with a Summit marker at the top", () => expect(texts(buildBeats(t, [at(1, { poiType: "summit", label: "Top" })], {}, night), "caption")).toContain("Summit"));
it("says nothing about night for a day story", () => { const c = texts(buildBeats(t, [], {}, { nightStart: false, firstLightP: null }), "caption"); expect(c).not.toContain("Headlamps on"); expect(c).not.toContain("First light"); });
it("turns automatic beats off", () => expect(buildBeats(t, [], { autoBeats: false }, night)).toEqual([]));
it("places an on-route marker", () => { const b = buildBeats(t, [at(0.3)], { autoBeats: false }, night); expect(b).toHaveLength(1); expect(b[0]).toMatchObject({ kind: "label", text: "Hut", markerIndex: 0, auto: false }); expect(b[0].p).toBeCloseTo(0.3, 2); });
it("adds caption and photo beats for a marker", () => expect(buildBeats(t, [at(0.3, { caption: "Coffee", photos: ["a.jpg", "b.jpg"] })], { autoBeats: false }, night).map((x) => x.kind).sort()).toEqual(["caption", "label", "photo"]));
it("treats a far marker as a landmark", () => { const b = buildBeats(t, [{ lat: 19.2, lng: -96.5, label: "Volcano", poiType: "other", caption: "x", photos: ["a.jpg"] }], { autoBeats: false }, night); expect(b.map((x) => x.kind)).toEqual(["landmark"]); });
it("marks safety-critical markers unverified", () => { expect(buildBeats(t, [at(0.4, { poiType: "rappel" })], { autoBeats: false }, night)[0].unverified).toBe(true); expect(buildBeats(t, [at(0.4, { poiType: "meetup" })], { autoBeats: false }, night)[0].unverified).toBe(true); expect(buildBeats(t, [at(0.4)], { autoBeats: false }, night)[0].unverified).toBeFalsy(); });
it("lets a marker's caption replace a nearby automatic one", () => { const c = texts(buildBeats(t, [at(0.5, { caption: "Lunch rock" })], {}, night), "caption"); expect(c).toContain("Lunch rock"); expect(c.some((x) => x.startsWith("Halfway"))).toBe(false); });
it("drops the share-of-climb caption on a full traverse", () => expect(texts(buildBeats(buildTrack(rampRoute(), "full")!, [], { span: "full" }, night), "caption").some((x) => x.startsWith("Halfway"))).toBe(false));
it("survives a marker type it does not know", () => expect(buildBeats(t, [at(0.2, { poiType: "heliport" as never })], { autoBeats: false }, night)[0].kind).toBe("label")); // Review Focus 5
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implement** `beats.ts`.
- [ ] **Step 4:** `npm test` PASS.
- [ ] **Step 5: Commit** — "Add reel beats: markers and automatic captions become the story".

---

### Task 5: Timeline — one frame for any instant

**Files:** Create `src/lib/reel/timeline.ts`, `src/lib/reel/timeline.test.ts`; extend `src/lib/reel/types.ts`

**Interfaces — Consumes:** everything from Tasks 2–4; `sunPosition`.
**Produces:**

```ts
export type ReelFrame = {
  phase: "opening" | "title" | "descent" | "climb" | "summit" | "outro";
  progress: number;                                   // 0..1 of the route drawn
  head: TrackPoint;
  tod: number; sunAzimuthDeg: number | null;          // null when the story, not the real sun, decides
  camera: { lng: number; lat: number; pitch: number; bearing: number; padTop: number; zoom?: number; fitM?: number; globeZoom?: number };
  lamps: { lng: number; lat: number; strength: number }[];
  titleOpacity: number; hudOpacity: number;
  hud: { eleM: number; gainedM: number; walkedM: number; slopeDeg: number; clock: string | null };
  labels: { beatId: string; opacity: number }[];
  caption: { text: string; opacity: number } | null;
  card: { photos: string[]; index: number; opacity: number } | null;
  summit: { pulse: number; lampsArrived: number } | null;
};
export type Timeline = { totalS: number; beats: (Beat & { t: number })[]; phases: { t: number; label: string }[]; frame(t: number): ReelFrame };
export function buildTimeline(input: { track: Track; markers: TripMarker[]; config: ReelConfig; placeholderCards?: boolean }): Timeline;
// placeholderCards (Studio only): when no marker has photos, add two photo beats with `photos: []` at p 0.3 and 0.62; the overlay prints "Your photo here" for an empty card
export const TIMING = { title: 3, descent: 3, climb: 40, outro: 6, summit: 4, photoHold: 1.6, opening: { space: 4, continent: 3, country: 2, region: 1, area: 0, trailhead: 0 } } as const;
export const LONG_REEL_S = 90;
```

Rules:
- Order of phases: opening (if its length is above 0) → title → descent → climb → summit (if `summitMoment`) → outro. `totalS` is the sum, plus `1.6 × (photos − 1)` for every photo beat.
- Climb progress follows the spike's curve (`progressAt` in `ClimbReelImpl.tsx`) across 40 s of *moving* time. A photo beat with `n > 1` photos inserts a hold of `1.6 × (n − 1)` s when progress reaches `min(p + 0.04, 1)`; progress is constant during a hold. Holds from different beats never overlap: if two would start within the same moment, the later `p` waits for the earlier to finish.
- `placeholderCards` adds its two empty photo beats only when no marker has photos; they add no hold. Test: `buildTimeline({ track, markers: [], config: {}, placeholderCards: true }).beats.filter((b) => b.kind === "photo").map((b) => b.photos)` equals `[[], []]`, and with one marker that has photos no empty one is added.
- `card`: shows from the photo beat's `p` for 0.085 of progress (the spike's `CARD_HOLD`), with 0.01 fades. `index` is 0 until the hold starts, then steps every 1.6 s, and stays on the last photo to the end of the window. At most one card.
- `caption`: the spike's window (0.075 of progress, same fades). At most one; the later one wins.
- `labels`: an on-route label fades in over `[p − 0.20, p − 0.12]` and out over `[p + 0.01, p + 0.04]`; a milestone the same; a landmark fades in over progress 0.80–0.90 and stays.
- `tod`: with `hasRealDay(config)`, from `todFromSunAltitude` of `sunPosition(instantAt(...), head.lat, head.lng)` and `sunAzimuthDeg` is set; otherwise `todForStory(config.story ?? "day", progress)` and `sunAzimuthDeg` is `null`. In the title and outro phases `tod` eases to 1 as in the spike. `buildBeats` gets `nightStart = tod at climb start < 0.5` and `firstLightP` = the first progress at which `tod` crosses 0.5 (or `null`).
- `lamps`: the spike's ten offsets ahead of the head (`[70,96,215,242,268,430,458,650,676,910]` m), strength falling to 0 as `tod` passes 0.8; empty when `headlamps` is false or the climb starts in daylight.
- `camera`: title uses the spike's `heroPose` (pitch 71, `padTop` 0.46, `fitM` = the route's ground span); climb uses `climbPose` (pitch 76→79, zoom 13.7→14.9, `padTop` 0.56, bearing `headingAt`); descent and outro blend between them as the spike's `mix`. The opening phase blends `globeZoom` from the level's zoom in `INTRO_ZOOM` (`src/lib/fly-tour.ts`) to the title pose.
- `summit`: during the summit phase progress is 1, `pulse` runs 0→1 over the first second, `lampsArrived` counts 0→10 over 3 s, and `camera.bearing` turns 90° across the phase. The card shows the photos of a `summit`-type marker at the top, if any.
- `hud.clock` is `clockLabel(config, progress)`; `slopeDeg` is `slopeDegAt` (120 m).

- [ ] **Step 1: Write the failing tests:**

```ts
const track = buildTrack(rampRoute(), "to-high-point")!;
const mk = (p: number, photos: string[], extra: Partial<TripMarker> = {}): TripMarker => { const q = pointAt(track, p * track.totalM); return { lat: q.lat, lng: q.lng, label: "M", poiType: "other", photos, ...extra }; };
const build = (config: ReelConfig = {}, markers: TripMarker[] = []) => buildTimeline({ track, markers, config });

it("is 52 s with no summit moment", () => expect(build({ summitMoment: false }).totalS).toBe(52));
it("adds the summit moment by default", () => expect(build().totalS).toBe(56));
it("adds the opening", () => { expect(build({ opening: "space", summitMoment: false }).totalS).toBe(56); expect(build({ opening: "region", summitMoment: false }).totalS).toBe(53); });
it("adds 1.6 s for each photo after the first", () => { expect(build({ summitMoment: false }, [mk(0.3, ["a"])]).totalS).toBe(52); expect(build({ summitMoment: false }, [mk(0.3, ["a", "b", "c"])]).totalS).toBeCloseTo(55.2); });
it("starts on the title and ends at the top", () => { const tl = build(); expect(tl.frame(0).phase).toBe("title"); expect(tl.frame(0).titleOpacity).toBe(1); expect(tl.frame(tl.totalS - 6.01).progress).toBe(1); });
it("is a pure function of time", () => { const tl = build({ story: "alpine-start" }, [mk(0.3, ["a", "b"])]); expect(tl.frame(20)).toEqual(tl.frame(20)); });
it("never runs backwards during the climb", () => { const tl = build({}, [mk(0.3, ["a", "b", "c"])]); let last = 0; for (let s = 6; s < tl.totalS - 10; s += 0.25) { const p = tl.frame(s).progress; expect(p).toBeGreaterThanOrEqual(last); last = p; } });
it("holds the climb while photos step", () => { const tl = build({ summitMoment: false }, [mk(0.3, ["a", "b", "c"])]); const b = tl.beats.find((x) => x.kind === "photo")!; const seen = new Set<number>(); let held = 0, prev = -1; for (let s = b.t; s < b.t + 8; s += 0.1) { const f = tl.frame(s); if (f.card) seen.add(f.card.index); if (f.progress === prev) held++; prev = f.progress; } expect([...seen].sort()).toEqual([0, 1, 2]); expect(held).toBeGreaterThan(25); });
it("is night at the start of an alpine start and day at the end", () => { const tl = build({ story: "alpine-start" }); expect(tl.frame(7).tod).toBeLessThan(0.2); expect(tl.frame(tl.totalS).tod).toBe(1); expect(tl.frame(7).lamps.length).toBe(10); });
it("has no lamps and no night for a day story", () => { const tl = build({ story: "day" }); expect(tl.frame(20).tod).toBe(1); expect(tl.frame(20).lamps).toEqual([]); expect(tl.beats.some((b) => b.text === "Headlamps on")).toBe(false); });
it("defaults to day when no story was chosen", () => expect(build().frame(20).tod).toBe(1)); // nothing shown that nobody chose
it("follows the real sun when the day is known", () => { const tl = build({ date: "2026-07-14", startClock: "01:00", summitClock: "07:05", utcOffsetMin: -360 }); expect(tl.frame(7).tod).toBe(0); expect(tl.frame(7).sunAzimuthDeg).not.toBeNull(); expect(tl.frame(6).hud.clock).toBe("1:00 AM"); expect(tl.frame(tl.totalS - 11).tod).toBeGreaterThan(0.7); });
it("shows no clock without times", () => expect(build({ story: "alpine-start" }).frame(20).hud.clock).toBeNull());
it("gives every beat a time inside the reel, in order", () => { const tl = build({}, [mk(0.3, ["a"]), mk(0.6, [], { caption: "Rest" })]); const ts = tl.beats.filter((b) => b.kind !== "landmark").map((b) => b.t); expect(ts).toEqual([...ts].sort((a, b) => a - b)); expect(Math.max(...ts)).toBeLessThan(tl.totalS); });
it("reports numbers a HUD can print", () => { const f = build().frame(26); for (const v of Object.values({ ...f.hud, clock: 0 })) expect(Number.isFinite(v as number)).toBe(true); });
// Review Focus 4
it("plays crowded photo markers one after another", () => { const tl = build({ summitMoment: false }, [mk(0.3, ["a", "b", "c"]), mk(0.3, ["d", "e"]), mk(0.303, ["f", "g"])]); expect(tl.totalS).toBeCloseTo(52 + 3.2 + 1.6 + 1.6); for (let s = 0; s < tl.totalS; s += 0.1) { const f = tl.frame(s); if (f.card) expect(f.card.index).toBeLessThan(f.card.photos.length); } });
it("accepts markers at the very start and the very top", () => { const tl = build({}, [mk(0, ["a", "b"]), mk(1, ["c", "d"], { poiType: "summit" })]); expect(Number.isFinite(tl.totalS)).toBe(true); expect(tl.frame(tl.totalS - 8).phase).toBe("summit"); expect(tl.frame(tl.totalS - 8).card?.photos).toEqual(["c", "d"]); });
it("flags a long reel", () => expect(build({}, Array.from({ length: 4 }, (_, i) => mk(0.2 + i * 0.15, ["1", "2", "3", "4", "5", "6", "7", "8"]))).totalS).toBeGreaterThan(LONG_REEL_S));
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implement** `timeline.ts`. Build once: the beats, then a table mapping reel time ↔ climb progress that includes the holds; `frame(t)` only looks things up. If the file passes 200 lines, move the camera poses to `src/lib/reel/camera.ts`.
- [ ] **Step 4:** `npm test` PASS.
- [ ] **Step 5: Commit** — "Add the reel timeline: every instant is one pure frame".

---

### Task 6: The renderer — `TripReel`

**Files:**
- Create: `src/components/reel/TripReel.tsx` (the `dynamic` wrapper, `ssr: false`), `TripReelImpl.tsx` (map lifecycle and the frame loop), `reel-map.ts` (the Mapbox style, `paintFrame(map, frame, ctx)`, weather), `ReelOverlay.tsx` (title, HUD, caption, photo card, cover; painted through refs, never React state per frame), `ReelPins.ts` (label pins)
- Create: `src/lib/reel/playhead.ts`, `src/lib/reel/playhead.test.ts`
- Create: `src/lib/brand.ts`; Modify: `.env.example`
- Create: `src/app/lab/reel/page.tsx` (dev-only harness, 404 in production, like `src/app/lab/climb/page.tsx`)
- Modify: `src/app/globals.css` (a `.reel-*` block ported from the spike's `.climb-*` block)

**Interfaces — Consumes:** `buildTrack`, `buildTimeline`, `ReelFrame`, `skyAt`.
**Produces:**

```ts
// playhead.ts — the reel's clock, outside React so nothing re-renders 60 times a second
export type Playhead = { now(): number; seek(t: number): void; subscribe(fn: (t: number) => void): () => void };
export function createPlayhead(): Playhead;

// TripReel.tsx
export type TripReelProps = {
  route: MapRoutePoint[][]; markers: TripMarker[]; title: string; region: string; color: string;
  config: ReelConfig; mode: "studio" | "embed" | "export";
  playhead?: Playhead; playing?: boolean;          // studio mode: the Studio owns time
  showPlaceholderCards?: boolean;                   // studio only: "Your photo here" at p 0.3 and 0.62 when no marker has photos
  onReady?: (info: { totalS: number; beats: Timeline["beats"]; phases: Timeline["phases"] }) => void;
  onEnded?: () => void;
};
// brand.ts
export const BRAND: { name: string; logoUrl: string; url: string }; // NEXT_PUBLIC_BRAND_NAME / _LOGO_URL / _URL, each "" when unset
```

Behaviour: when `buildTrack` returns `null` the component renders `.reel-unavailable` with the text "This route has no elevation data, so it can't play as a reel." and no map. In `embed` mode it plays itself and loops; tap toggles pause; with `prefers-reduced-motion` it shows the title frame and a play button. In `export` mode there is no cover and `window.__reel = { totalS, frame(t): Promise<boolean> }` resolves when the instant has painted (the spike's `__climb.frame`). The route and accents use `color`; headlamps stay `#fff1c2`. `BRAND.logoUrl`, when set, shows top-right in the frame (the spike's `.climb-brand`). A label pin for an `unverified` beat has class `is-unverified` (dashed amber border, the same amber as `.plot-pin.is-critical`) and its text ends with " · unverified".

The HUD prints in `config.units` (both, as the spike shows, by default). The small line above the title shows `config.kicker` and nothing when it is empty (the spike's "Trailhead to summit · one night" is a claim nobody entered). Named peaks on the horizon still come from `/api/peaks`, as in the spike. During the summit phase, `config.confetti` adds a short burst of CSS particles in the overlay; off by default.

Carry over every lesson in the spec's "What the spike taught": a second raster source for the tint layer; a two-class selector for the map container; opacity on an inner pin element; never gate on `map.isStyleLoaded()`; the cover lifts after the first frame's tiles, then the climb's poses are fetched with `preloadOnly`.

- [ ] **Step 1: Write the failing test** `playhead.test.ts`:

```ts
it("tells subscribers when time moves", () => { const p = createPlayhead(); const seen: number[] = []; const off = p.subscribe((t) => seen.push(t)); p.seek(3); p.seek(4.5); off(); p.seek(9); expect(seen).toEqual([3, 4.5]); expect(p.now()).toBe(9); });
it("ignores a seek to the same instant", () => { const p = createPlayhead(); let n = 0; p.subscribe(() => n++); p.seek(2); p.seek(2); expect(n).toBe(1); });
```

- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implement `playhead.ts` → PASS.
- [ ] **Step 4: Build the renderer.** `reel-map.ts` holds the style object and `atmosphere` from the spike, driven by `skyAt(frame.tod)`; when `frame.sunAzimuthDeg` is set it replaces the spike's keyframed light direction. `TripReelImpl` builds the track and timeline with `useMemo`, owns one `requestAnimationFrame` loop, and calls `paintFrame` and the overlay's `paint` only when the instant changed.
- [ ] **Step 5: Add the harness page** rendering `<TripReel mode="embed" …>` from `featuredPlot(FEATURED[0])` with `config={{ story: "alpine-start", startClock: "01:00", summitClock: "07:05" }}`; `?export=1` switches to `mode="export"`.
- [ ] **Step 6: Verify in a browser** at `http://localhost:3000/lab/reel` against the spike at `/lab/climb`: same look at 0 s, 12 s, 27 s, 41 s and the last second; snow and rain when `config.weather` is set; no console errors; cover lifts within about 2 s on a warm cache. Then `?export=1` and in the console `await __reel.frame(20)` returns `true`.
- [ ] **Step 7:** `npm run lint`, `npx tsc --noEmit`, `npm run build` clean.
- [ ] **Step 8: Commit** — "Add TripReel: the reel player drawn from pure frames".

---

### Task 7: The Studio store

**Files:** Create `src/components/studio/useStudio.ts`, `src/components/studio/useStudio.test.ts`

**Interfaces — Consumes:** `Trip`, `TripInput`, `TripMarker`, `FlyConfig`, `ReelConfig`, `createTrip`, `updateTrip`, `loadTrips` and the editor functions in `db.ts`; `importPlotFile`.
**Produces:**

```ts
export type Draft = { id?: string; slug?: string; title: string; region: string; route: MapRoutePoint[][]; markers: TripMarker[]; color: string; summitM: number | null; distanceM: number; gainM: number; autoplay: boolean; published: boolean; fly: FlyConfig };
export type SectionId = "trips" | "route" | "look" | "markers" | "share" | "team";
export type StudioView = "flyby" | "reel";
export type StudioState = {
  trips: Trip[]; draft: Draft | null; dirty: boolean; busy: boolean; error: string;
  view: StudioView; section: SectionId | null; selectedMarker: number | null; addMode: boolean;
  playing: boolean; pendingNav: (() => void) | null;
  // actions
  setTrips(t: Trip[]): void; patch(p: Partial<Draft>): void; patchFly(p: Partial<FlyConfig>): void; patchReel(p: Partial<ReelConfig>): void;
  patchMarker(i: number, p: Partial<TripMarker>): void; addMarker(m: TripMarker): void; removeMarker(i: number): void;
  applyImport(plot: AtlasPlot): void;                // keeps hand-placed markers, as today's onFile
  guarded(fn: () => void): void; confirmNav(): void; cancelNav(): void;
  selectTrip(t: Trip): void; newTrip(): void; loadDemo(): void;   // loadDemo: draft from featuredPlot(FEATURED[0]), unsaved
  setView(v: StudioView): void; openSection(s: SectionId | null): void; selectMarker(i: number | null): void;
  setPlaying(b: boolean): void; setError(e: string): void; markSaved(saved: Trip): void;
};
export const useStudio: UseBoundStore<StoreApi<StudioState>>;
export const blankDraft: () => Draft;
export const reelOf: (d: Draft | null) => ReelConfig;      // d?.fly.reel ?? {}
export const needsStory: (d: Draft | null) => boolean;     // no story chosen and no real day
```

Rules: every `patch*`, marker action and `applyImport` sets `dirty`. `guarded(fn)` runs `fn` when clean, otherwise parks it in `pendingNav`. `selectTrip` and `newTrip` reset `dirty`, `error`, `addMode`, `selectedMarker`, `playing` and keep `view`. `selectMarker(i)` also opens the Markers section. Network calls stay in the components that trigger them; the store is synchronous so it can be tested without a browser.

- [ ] **Step 1: Write the failing tests** (reset with `useStudio.setState(useStudio.getInitialState())` before each):

```ts
const s = () => useStudio.getState();
it("marks the draft dirty on any edit", () => { s().newTrip(); expect(s().dirty).toBe(false); s().patch({ title: "Baker" }); expect(s().dirty).toBe(true); });
it("parks navigation while there are unsaved changes", () => { s().newTrip(); s().patch({ title: "x" }); let ran = 0; s().guarded(() => ran++); expect(ran).toBe(0); expect(s().pendingNav).not.toBeNull(); s().confirmNav(); expect(ran).toBe(1); expect(s().pendingNav).toBeNull(); });
it("navigates at once when clean", () => { s().newTrip(); let ran = 0; s().guarded(() => ran++); expect(ran).toBe(1); });
it("keeps hand-placed markers when a route is replaced", () => { s().newTrip(); s().addMarker({ lat: 1, lng: 2, label: "Mine", poiType: "camp" }); s().applyImport({ title: "T", route: rampRoute(), markers: [{ lat: 9, lng: 9, label: "File", poiType: "water" }], distanceM: 10, gainM: 5 }); expect(s().draft!.markers.map((m) => m.label)).toEqual(["Mine"]); expect(s().draft!.summitM).toBe(5000); });
it("merges reel settings without losing fly-by ones", () => { s().newTrip(); s().patchFly({ pitch: 60 }); s().patchReel({ weather: "snow" }); s().patchReel({ story: "day" }); expect(s().draft!.fly).toEqual({ pitch: 60, reel: { weather: "snow", story: "day" } }); });
it("asks for a story until one is chosen or the day is known", () => { s().newTrip(); expect(needsStory(s().draft)).toBe(true); s().patchReel({ story: "day" }); expect(needsStory(s().draft)).toBe(false); s().patchReel({ story: undefined, date: "2026-07-14", startClock: "01:00", summitClock: "07:05" }); expect(needsStory(s().draft)).toBe(false); });
it("opens the markers section when a marker is selected", () => { s().newTrip(); s().addMarker({ lat: 1, lng: 2, label: "A", poiType: "camp" }); s().selectMarker(0); expect(s().section).toBe("markers"); expect(s().selectedMarker).toBe(0); });
it("clears the selection when its marker is removed", () => { s().newTrip(); s().addMarker({ lat: 1, lng: 2, label: "A", poiType: "camp" }); s().selectMarker(0); s().removeMarker(0); expect(s().selectedMarker).toBeNull(); });
// Review Focus 5
it("opens a trip saved by the old Studio", () => { const old = { id: "1", slug: "a", title: "A", region: "", route: rampRoute(), markers: [{ lat: 1, lng: 2, label: "L", poiType: "camp" }], color: "#57eaff", summitM: 5000, distanceM: 1, gainM: 1, autoplay: true, published: true, fly: { intro: "space" }, createdAt: "" } as Trip; s().selectTrip(old); expect(reelOf(s().draft)).toEqual({}); expect(needsStory(s().draft)).toBe(true); expect(s().draft!.fly.intro).toBe("space"); });
it("loads the demo route unsaved", () => { s().loadDemo(); expect(s().draft!.id).toBeUndefined(); expect(s().draft!.route[0].length).toBeGreaterThan(100); expect(s().dirty).toBe(true); });
```

- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implement with `create` from `zustand`. **Step 4:** PASS.
- [ ] **Step 5: Commit** — "Add the Studio store: one place for the draft trip and what is open".

---

### Task 8: The Studio shell, with the fly-by working exactly as before

**Files:**
- Create in `src/components/studio/`: `StudioShell.tsx`, `StudioTopBar.tsx`, `StudioRail.tsx`, `StudioInspector.tsx`, `controls.tsx` (`Pills`, `Toggle`, `Stat`, `Field`), `TripsSection.tsx`, `RouteSection.tsx`, `FlybyLook.tsx`, `MarkersSection.tsx`, `ShareSection.tsx`, `TeamSection.tsx`, `useStudioActions.ts` (save, delete, import, invite, revoke: the async code lifted from today's `TripStudio.tsx`)
- Modify: `src/components/TripStudio.tsx` (becomes `export default function TripStudio(props) { return <StudioShell {...props} />; }`)
- Modify: `src/app/lab/studio/page.tsx` — replace the mockup with the real thing for dev checks without a sign-in: still `notFound()` in production, renders `<TripStudio baseUrl="" userId="dev" />`. Reads go through RLS as an anonymous visitor (published trips only) and saves are refused by RLS, which is the point: layout, fly-by and reel can be checked, nothing can be written.
- Modify: `src/app/globals.css` (add a `.st-*` block ported from the mockup's `.sm-*` block; delete the `.studio-list`, `.studio-edit`, `.studio-preview`, `.studio-bar` rules and any other `.studio-*` rule no longer referenced; keep `.studio-locked` and whatever `StudioLogin` and `src/app/studio/page.tsx` use)

**Interfaces — Consumes:** `useStudio` (Task 7), `TripGlobe` (unchanged props), `useIdleReveal(hold, delayMs)` from `src/lib/use-idle-reveal.ts`, `BRAND`.
**Produces:** `StudioShell({ baseUrl, userId })`; `useStudioActions()` returning `{ save, removeTrip, importFile, invite, unInvite, revokeEditor, refresh }`.

Layout (spec section 5 and the mockup): full-bleed `TripGlobe` behind everything; top bar (brand logo or the word "Studio", trip switcher dropdown with Live / Draft badge and New trip, Fly-by | Reel switch, Save with the unsaved dot); left icon rail of six sections; one closable inspector on the right; a bottom bar that in Fly-by view holds ▶ Fly / ■ Stop and the route's stats. The rail and inspector fade while a flight plays and return on pointer movement or Stop. Under 900 px wide the inspector becomes a bottom sheet and the rail a row above it. Panels keep the dark glass look in both site themes.

Where today's controls go: *Trips* — list, New trip, delete with its confirm and LIVE warning. *Route* — upload / replace (file button; accepts `.gpx,.geojson,.json`), stats, title, region, colour swatches. *Look* (Fly-by view) — opening, camera angle, pace, light, sun sweep, exactly today's five. *Markers* — list, label, type (now from `TRIP_POI`), remove, "+ Add marker" click-to-add, drag to move. *Share* — autoplay, published with the unpublish warning, embed URL and snippet with Copy. *Team* — editors, invite by email, pending invites, revoke with confirm, no self-revoke.

- [ ] **Step 1: Lift the async actions** into `useStudioActions.ts`, reading and writing the store. `save()` still calls `track("trip_save", …)`.
- [ ] **Step 2: Build the shell and the six sections.** Reel view shows a placeholder panel ("Reel view arrives in the next step") until Task 9.
- [ ] **Step 3: Port the styles** as `.st-*`; remove dead `.studio-*` rules (`grep -n "studio-" src` to confirm nothing still references one you delete).
- [ ] **Step 4: Verify every guard in a browser**, signed in as an editor at `/studio`. Each line must hold:
  - Edit a title, click another trip → the unsaved-changes prompt appears; Stay keeps the edit, Leave discards it.
  - Edit, then reload the tab → the browser's leave warning appears.
  - Save with no route → the error "Upload a route (GPX or GeoJSON) first." shows as a toast.
  - Delete a published trip → the LIVE warning appears before anything is deleted (cancel it).
  - Untick Published on a live trip → the unpublish warning appears.
  - Team: your own row has no Revoke; revoking another editor asks first (cancel it).
  - ▶ Fly plays the same flight as before with the same settings; ■ Stop stops it; panels fade during the flight.
  - Add a marker by clicking the map, drag it, rename it, change its type, remove it.
  - The embed snippet and URL copy; `/embed/<slug>` of a published trip plays as before.
- [ ] **Step 5:** `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build` clean.
- [ ] **Step 6: Commit** — "Rebuild the Studio as a full-bleed shell with floating panels".

---

### Task 9: Reel view, timeline and reel settings

**Files:**
- Create in `src/components/studio/`: `ReelStage.tsx` (the 9:16 frame centred over the dimmed map), `StudioTimeline.tsx`, `ReelLook.tsx`, `StoryPrompt.tsx`
- Modify: `StudioShell.tsx`, `StudioInspector.tsx`, `TripsSection.tsx`, `src/lib/telemetry.ts`, `src/app/globals.css`

**Interfaces — Consumes:** `TripReel` and `Playhead` (Task 6), `useStudio`, `needsStory`, `LONG_REEL_S`.

Behaviour:
- Switching to Reel calls `track("trip_view_switch", { props: { view } })`. If the route cannot make a reel, the stage shows the renderer's explanation. If `needsStory(draft)`, `StoryPrompt` covers the stage: "What kind of day is this?" with two buttons, **Alpine start** ("Night start, headlamps, sunrise on top") and **Day** ("Daylight throughout"), and a third line, "or enter the date and times in Look".
- `ReelStage` renders `<TripReel mode="studio" playhead={…} playing={…} showPlaceholderCards …/>` from the draft (not the saved trip), so every edit shows at once. One `Playhead` per Studio, created with `useRef`.
- `StudioTimeline` (ported from the mockup's `.sm-timeline`): play / pause, current time and total, a track that scrubs by pointer and by ← → (1 s), a tick per beat (milestone a line, caption a dot with its text above, photo a small card), phase labels below, the playhead moved by subscription. Clicking a tick seeks to 0.6 s after it; a tick that belongs to a marker also calls `selectMarker`. Starting play calls `track("reel_play", { props: { surface: "studio" } })`. Past `LONG_REEL_S` the total turns amber with the title "Longer than 90 seconds".
- `ReelLook`: stat cards (Length, Beats); Opening (the six levels); Story (hidden when the day is known); Date, Trailhead time, Top-out time, Time zone (a select of UTC offsets, prefilled from the route's longitude, saved as `utcOffsetMin` only when changed); Weather; Units; toggles Headlamps, Automatic captions, Summit moment, Confetti; Kicker text. Help text under the slope-related toggle area: "Slope is the average grade of the recorded track over 120 m. It is not a measure of the terrain beside it."
- Trips section gains "Start from the demo route" (calls `loadDemo`) when there are no trips or the draft is blank.
- In Reel view the rail and inspector fade while playing, as in Fly-by. The Markers section shows "Markers are placed on the Fly-by map" with an **Edit on map** button that switches view.

- [ ] **Step 1:** Add `"reel_play" | "trip_view_switch" | "trip_photo_add"` to the event union in `src/lib/telemetry.ts`.
- [ ] **Step 2: Build** the four components and wire them in.
- [ ] **Step 3: Verify in a browser:** load the demo route → Reel → the story prompt appears → Alpine start → it plays; scrubbing, ticks and ← → work; Snow shows snow while playing; changing Opening to Space lengthens the total by 4 s and opens from space; entering date `2026-07-14`, 01:00 and 07:05 hides Story and shows the clock; a GPX with no elevation shows the explanation instead of a map; Save, reload, reopen → every reel setting is still there; switching to Fly-by plays the old flight.
- [ ] **Step 4:** lint, types, tests, build clean.
- [ ] **Step 5: Commit** — "Add Reel view to the Studio with a timeline and reel settings".

---

### Task 10: Markers as beats in the Studio

**Files:** Modify `src/components/studio/MarkersSection.tsx`, `StudioTimeline.tsx`, `src/app/globals.css`

Behaviour:
- Each marker row expands to: label, type (grouped: places first, then a "Shown as unverified" group holding Rappel station, Anchor, Crack system, Emergency meetup), and a one-line caption field, 80 characters at most. For a safety-critical type the caption field is labelled **Observation** and the row carries the dashed-amber treatment and the word "unverified".
- A marker more than 150 m from the route shows "Off the route: appears as a distant landmark near the top" (use `nearestOnTrack`).
- The selected marker's row is highlighted and scrolled into view; its tick on the timeline is highlighted. Selecting a row seeks the playhead to that marker's beat.
- The reel shows the marker's label, caption and safety styling (already produced by Tasks 4–6).

- [ ] **Step 1: Build it.**
- [ ] **Step 2: Verify in a browser:** on the Fly-by map add a marker on the route, type "Summit register", caption "Sign the book" → in Reel its label fades in as the head approaches and the caption shows on arrival; add an "Emergency meetup" → dashed amber with "unverified" in the list, on the fly-by map and in the reel; add a Summit marker at the top → the last caption reads "Summit", remove it → "High point"; a marker placed 2 km off the route shows the landmark note.
- [ ] **Step 3:** lint, types, tests clean.
- [ ] **Step 4: Commit** — "Let markers carry captions and drive the reel, with the safety styling kept".

---

### Task 11: Photos — upload, auto-place, carousel

**Files:**
- Create: `src/lib/trip-media.ts`, `src/lib/reel/photo-place.ts`, `src/lib/reel/photo-place.test.ts`
- Create: `src/components/studio/MarkerPhotos.tsx`, `PhotoDrop.tsx`
- Modify: `src/lib/downscale.ts` (only if it cannot already produce a 1600 px JPEG; then add `downscaleTo(file, maxEdgePx, quality)` beside the existing export without changing it), `MarkersSection.tsx`, `ReelOverlay.tsx` (carousel dots and paused swipe/arrows), `src/app/globals.css`

**Interfaces — Produces:**

```ts
// trip-media.ts — the only file that talks to storage for trips
export async function uploadTripPhoto(tripId: string, file: File): Promise<{ url: string } | { error: string }>;
//   resized to at most 1600 px on the long edge, JPEG; path `trips/<tripId>/<crypto.randomUUID()>.jpg` in bucket "panoramas"; upsert false
// photo-place.ts — pure
export type GeoPhoto = { url: string; lat?: number; lng?: number };
export function placePhotos(track: Track, markers: TripMarker[], photos: GeoPhoto[]): { markers: TripMarker[]; unplaced: string[] };
```

`placePhotos` rules: a photo with a position within 150 m of the route joins the nearest existing marker within 100 m of the photo; otherwise it creates a marker `{ label: "Photo", poiType: "other" }` at the nearest point on the route. No position, or farther than 150 m → `unplaced`. A marker never exceeds `MAX_PHOTOS_PER_MARKER` (8); the overflow goes to `unplaced`. Input arrays are not mutated.

Behaviour: photos need a saved trip (`draft.id`); before the first save the drop zone reads "Save the trip once, then add photos." `PhotoDrop` accepts several images, and for each: **reads GPS with `extractCaptureGeo(file)` from the original file first**, then uploads the resized copy, then calls `placePhotos` once with all results and writes markers and `unplacedPhotos` to the draft; it emits `track("trip_photo_add", { props: { count, placed } })`. A failed upload shows one toast naming how many failed and continues with the rest. `MarkerPhotos` shows a marker's thumbnails with add, drag to reorder, and remove (remove only drops the URL; the file stays, per Global Constraints). The Unplaced tray lists `unplacedPhotos`; each can be dragged onto a marker row or removed. In the reel a multi-photo card shows dots; while paused, arrows and swipe step through.

- [ ] **Step 1: Write the failing tests** `photo-place.test.ts`:

```ts
const t = buildTrack(rampRoute(), "to-high-point")!;
const on = (p: number, url: string, offLng = 0): GeoPhoto => { const q = pointAt(t, p * t.totalM); return { url, lat: q.lat, lng: q.lng + offLng }; };
it("creates a marker on the route for a photo", () => { const r = placePhotos(t, [], [on(0.4, "a")]); expect(r.unplaced).toEqual([]); expect(r.markers).toHaveLength(1); expect(r.markers[0]).toMatchObject({ label: "Photo", poiType: "other", photos: ["a"] }); expect(nearestOnTrack(t, r.markers[0].lat, r.markers[0].lng).p).toBeCloseTo(0.4, 2); });
it("joins a marker within 100 m", () => { const q = pointAt(t, 0.4 * t.totalM); const r = placePhotos(t, [{ lat: q.lat, lng: q.lng, label: "Hut", poiType: "camp" }], [on(0.405, "a")]); expect(r.markers).toHaveLength(1); expect(r.markers[0].photos).toEqual(["a"]); });
it("groups photos taken together", () => expect(placePhotos(t, [], [on(0.4, "a"), on(0.4, "b"), on(0.401, "c")]).markers).toHaveLength(1));
it("does not mutate its input", () => { const m: TripMarker[] = [{ lat: pointAt(t, 4000).lat, lng: -97, label: "Hut", poiType: "camp" }]; placePhotos(t, m, [on(0.4, "a")]); expect(m[0].photos).toBeUndefined(); });
// Review Focus 2
it("leaves a photo with no position unplaced", () => expect(placePhotos(t, [], [{ url: "a" }])).toEqual({ markers: [], unplaced: ["a"] }));
it("leaves a photo far from the route unplaced", () => expect(placePhotos(t, [], [on(0.4, "a", 0.05)]).unplaced).toEqual(["a"]));
it("never puts more than eight on a marker", () => { const r = placePhotos(t, [], Array.from({ length: 11 }, (_, i) => on(0.4, `p${i}`))); expect(r.markers[0].photos).toHaveLength(8); expect(r.unplaced).toEqual(["p8", "p9", "p10"]); });
it("ignores a half position", () => expect(placePhotos(t, [], [{ url: "a", lat: 19.02 }]).unplaced).toEqual(["a"]));
```

- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implement `photo-place.ts` → PASS.
- [ ] **Step 4: Implement** `trip-media.ts` (browser client; a non-image or a file the canvas cannot decode returns `{ error }`), then the two components and the carousel.
- [ ] **Step 5: Verify in a browser with your own pictures only** (see the spec: no guest or client photo before Plan 3's migration): save a trip; drop three phone photos with GPS taken near the route's area if you have them, plus one screenshot (PNG, no GPS) → placed ones appear as markers with thumbnails, the screenshot sits in Unplaced; drag it onto a marker; reorder; the reel shows the card stepping through the photos and the total length grows by 1.6 s per extra photo; Save, reload → photos persist; remove one → it leaves the marker.
- [ ] **Step 6:** lint, types, tests, build clean.
- [ ] **Step 7: Commit** — "Add photos to markers: upload, placement by GPS and a carousel card".

---

### Task 12: Drop a route anywhere, branding, written guidance, tidy-up

**Files:**
- Modify: `src/components/studio/StudioShell.tsx` (route drop), `StudioTopBar.tsx` (brand), `.env.example`, `CLAUDE.md`
- Create: `src/lib/reel/README.md`, `docs/decisions/0001-reel-is-a-second-player.md`, `0002-studio-state-in-zustand.md`, `0003-reel-settings-live-in-fly-json.md`, `0004-nothing-shown-that-nobody-entered.md`
- Delete: `src/components/StudioMock.tsx` (if Task 8 has not already), the `MOCKUP (throwaway)` block in `src/app/globals.css`, and the `shell` / `brand` props and extra `__climb` fields added to `ClimbReelImpl.tsx` and `ClimbReel.tsx` for the mockup. The spike itself (`/lab/climb`) stays until Plan 4 replaces its export path.

Behaviour:
- Dragging a `.gpx`, `.geojson` or `.json` file anywhere over the Studio shows a full-window drop target ("Drop the route to import it") and imports through `useStudioActions().importFile`. Image files dropped outside the Markers drop zone are ignored with the toast "Drop photos in the Markers panel." Any other file: "That file isn't a GPX or GeoJSON route."
- `BRAND.logoUrl` set → the top bar shows the logo with the word "Studio" beside it; unset → just "Studio". `.env.example` gains the three `NEXT_PUBLIC_BRAND_*` lines with empty values and a comment that they are build-time.
- `src/lib/reel/README.md` (about a page): what each file does, the flow route → track → beats → timeline → frame → renderer, and the three rules that must hold (everything is a function of time; the safety rail; nothing shown that nobody entered).
- `CLAUDE.md`: update the Map for `src/lib/reel/`, `src/components/reel/`, `src/components/studio/`; add `npm test` to Commands; add a short "Recipes" list: add a marker type (`src/lib/trip-poi.ts` only), add an automatic caption (`beats.ts` + a test), add a story (`sky.ts`, `ReelStory`, `StoryPrompt`), change the overlay (`ReelOverlay.tsx` + the `.reel-*` block).
- Each decision file: what was decided, why, what was rejected, in under 15 lines, taken from the spec's Approaches and "Calls made after review".

- [ ] **Step 1: Build** the drop target and the brand.
- [ ] **Step 2: Write** the README, the `CLAUDE.md` changes and the four decision files.
- [ ] **Step 3: Delete** the mockup and its hooks; `grep -rn "StudioMock\|sm-\|climb-stage--shell\|climb-brand" src` returns nothing.
- [ ] **Step 4: Verify in a browser:** drop a GPX on the Studio → imported; drop a `.txt` → the toast; with `NEXT_PUBLIC_BRAND_LOGO_URL=/lab/kaf-logo-white.png` in `.env.local` and the dev server restarted, the logo shows in the top bar and in the reel; `/lab/climb` still plays.
- [ ] **Step 5: Run the whole checklist once more:** Task 8 Step 4 (every guard), then the `CLAUDE.md` review checklist. `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build` all clean.
- [ ] **Step 6: Commit** — "Add route drag-and-drop, client branding and the reel's written guidance; remove the mockup".

---

## After this plan

Stop and show David the Studio at `http://localhost:3000/studio` on branch `studio-reel`. Nothing is pushed. Merging to `main` deploys, so it is David's call, and Plans 2–4 are written after his reaction to the demo.
