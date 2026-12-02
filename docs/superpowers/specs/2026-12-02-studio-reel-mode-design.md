# Reel mode in the Studio, and a Studio redesign — design

Date: 2026-12-02 · Status: approved by David 2026-12-02 · Author: Claude, from a working session with David
Reviewed once by a fresh reader acting as the builder; the answers are folded in and the calls Claude
made are listed under "Calls made after review".

## Intent and why

Mick (Kaf Adventures, a paying client) showed David an Instagram reel: a mountain climb told in 60
seconds, starting at night with headlamps on the route, a live elevation counter, and the sky turning to
sunrise at the summit. He wants that. Panogram's Studio already lets an editor upload a GPX route and
publish an embeddable 3D fly-by. This adds a second way to play a trip, in that style, and makes the
Studio itself good enough to demo to a client.

A throwaway spike at `/lab/climb` proved the look works in Mapbox on the Pico de Orizaba demo route.
This design turns the spike into a real feature of the Studio.

**Who it is for.** The trip editor (David today, Mick's team next) who builds a reel from a route they
uploaded, and the visitor on the client's site who watches it in an iframe.

**What success looks like.** David opens `/studio`, picks a trip, switches to Reel, drops a few markers
with photos, scrubs the timeline, and it looks like something a client would pay for. The same reel
plays on the public embed.

## Goals

1. A trip can be played as a **reel**: night start, route that draws as it goes, headlamps, live
   elevation / gained / walked / slope, clock, elevation profile, night → alpenglow → day, optional snow
   or rain, title frame at start and end, loop.
2. The trip's **markers drive the story**: each marker's label appears on the mountain as the route head
   approaches it; a marker may carry a caption and photos that pop in as a card.
3. The editor controls it from the **Studio**: reel settings, markers, photos, and a timeline they can
   scrub, with what they see being exactly what the embed plays.
4. The **Studio is redesigned** around a full-bleed map with floating glass panels, per David's reference
   (the "Silvae" dashboard concept video).
5. The reel is available on the **public embed**.
6. Each published reel has a **share page**: a plain public link a client's guests can send to friends
   and family or post, with a proper link preview, a Share button and (when a video has been attached) a
   **Download video** button sized for Instagram.
7. A marker can carry **several photos**, shown as a small carousel, so a guided group's pictures can
   ride along with their climb.
8. A guide can **drop a group's photos onto a trip and they place themselves** along the route from each
   photo's GPS position.
9. **No database migration is needed to reach the demo point.** One migration follows, at the share-page
   step, and needs David's approval before it is pushed (see Data).

## Non-goals

- One-click video rendering inside the product. For now a video is rendered with the local capture
  script and attached to the trip in the Studio (see Export); guests then download that file. Rendering
  in the browser or on a server is a later project.
- Accounts, comments or likes on share pages. They are read-only pages.
- Guests uploading their own photos. It is the next project after this one and gets its own design
  (outline at the end).
- Multi-day trips told as several days. A reel is one continuous climb.
- Live or historical conditions (weather, avalanche danger, smoke, wildfires, terrain slope shading).
  That is its own project with its own design (outline at the end).
- 3D building models (a lodge, huts). No trip has a real building and position to place yet.
- Real light cast on the terrain by the headlamps. The spike's soft glow under each lamp stays.
- Faceted "low-poly" terrain. Mapbox cannot do it; it would need a custom 3D layer.
- Changing the existing fly-by's behaviour, or the Atlas, feed or annotation layer.
- Removing the Mapbox logo. Their terms require the logo and attribution to stay visible.

## Anti-goals (it fails if any of these happen, even if it works)

- The live fly-by embed that Kaf already uses changes or breaks.
- A rappel station, anchor or similar marker reads as verified or as a recommendation in the reel.
- The reel shows a place name, building or fact that nobody entered and the track does not prove.
- The Studio becomes prettier but loses a guard it has today (unsaved-changes prompt, live warnings on
  delete and unpublish, confirm before revoking an editor, stop for a running flight).
- A guest's photo ends up somewhere they did not expect. Share pages are unlisted (not indexed, not
  listed anywhere in the app) and their address is a short random code that cannot be guessed.
- It looks like a copy of the reference reel or the reference dashboard. Mechanics and layout ideas are
  reusable; their colours, wording and branding are not.

## Constraints

- `CLAUDE.md` protocols apply, in particular: styles only in `src/app/globals.css` with the existing
  tokens (no Tailwind, no UI kit); Mapbox loads client-only through `dynamic(..., { ssr: false })`;
  storage writes are authenticated-only; new user actions emit `track()` events; the safety rail
  (protocol 9); RLS is the security boundary; `supabase db push` is a production deploy needing explicit
  approval.
- Next.js 16 (check `node_modules/next/dist` when unsure). Mapbox GL JS 3.29.
- The embed runs inside a client's iframe: it must never show a framework error page, and it must work
  in both a tall and a wide frame.
- `prefers-reduced-motion` visitors never get an autoplaying camera move (the embed already honours this).
- **The Studio reference is outside the repo**: `~/Downloads/felvrabr_1795619602_4038271675023116627_35181032253.mp4`
  (14 s, a dashboard concept called "Silvae"). What to take from it: aerial imagery filling the whole
  canvas; controls as rounded, frosted panels floating over it; a slim vertical icon rail; pill-shaped
  labels on the map (dot · name · state); a stack of pill toggles; cards with one big number and a small
  state chip; one accent colour used only for the active thing. What not to take: its green palette, its
  name, wording, icons or chart designs.

## What exists today

- **Fly-by engine** `src/lib/fly-tour.ts`, played by `src/components/TripGlobe.tsx` /
  `TripGlobeImpl.tsx` on Mapbox Standard Satellite. Used by the Studio preview and `/embed/[slug]`.
- **Studio** `src/components/TripStudio.tsx` (one 420-line component) behind `src/app/studio/page.tsx`:
  trip list and editors on the left, map preview on the right, every control in a bar below the map.
  Marker editor: click to add, drag to move, name, type (from `POI` in `src/lib/types.ts`).
- **Data**: `trips` row with `route` and `markers` as JSONB, and `fly` as JSONB (`FlyConfig` in
  `src/lib/db.ts`). `TRIP_COLS` is the single column list shared by Studio and embed.
- **The spike**: `src/components/ClimbReelImpl.tsx`, `ClimbReel.tsx`, `src/app/lab/climb/page.tsx`, and a
  marked block at the end of `globals.css`. Dev-only, uncommitted.

### What the spike taught (keep these)

- The look depends on a **hand-built Mapbox style** (raw satellite + elevation, no Mapbox Standard), with
  the imagery's brightness re-coloured through a colour ramp that drifts blue → violet → alpenglow, then
  fades to true colour. Standard's light presets cannot do this.
- **Everything is a pure function of one time value.** `apply(t)` sets camera, sky, route, lamps and
  overlay. Scrubbing, playback and frame-by-frame capture all call the same function. Keep this.
- Two raster layers on **one** source did not stack on terrain (only the bottom one drew). The tint layer
  needs its own source.
- `mapbox-gl.css` sets `.mapboxgl-map { position: relative }`; a single-class absolute rule loses to it
  and the canvas collapses to 300px. Use a two-class selector.
- Mapbox owns a marker element's own `opacity` (it fades markers behind terrain). Put ours on an inner
  element.
- `map.isStyleLoaded()` is false through most of playback. Do not gate UI actions on it.
- Loading: lift the cover when the first frame's tiles are in, then fetch the rest of the climb with
  `jumpTo({ ..., preloadOnly: true })`. Measured about 1.2 s to first frame on a fast connection.
- Mapbox's built-in `setSnow` / `setRain` work in this style.

## Approaches

### How the reel is built into the app

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | A second player beside the fly-by: a new `TripReel` component on its own hand-built style. A trip can be played either way. | Two map players to maintain, but the live fly-by embed is untouched and each can evolve freely. |
| B | Add the overlay, headlamps and night to the existing fly-by on Mapbox Standard. | One player, but Standard cannot be re-coloured the way the look needs, and every change risks the embed Kaf already uses. |
| C | Replace the fly-by with the reel. | Simplest to explain, but breaks the live embed's behaviour and loses the from-space opening. |

David approved the direction ("reel view per trip, same route and markers"); A is Claude's call on how.

### How the Studio is redesigned

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | Full-bleed map; controls float over it as glass panels (icon rail, one inspector panel, a timeline bar). Panels step back while a reel or fly-by plays. | Matches the reference and gives the reel a timeline. It reverses the earlier "all controls in a bar below a clean map" choice; the map stays clean during playback instead. |
| 2 | Keep today's layout and restyle it. | Cheap, but there is nowhere natural for a timeline and it will not read as a new product. |

David asked for the reference look; 1 is the only approach that delivers it.

### Where reel settings and marker extras are stored

| | Approach | Trade-off |
|---|---|---|
| **i (chosen for now)** | Inside JSONB the trip already has: reel settings under `fly.reel`, caption and photos on each marker object. | No migration, so it can be demoed without a production database deploy. `fly.reel` is a slightly odd home. |
| ii | A new `trips.reel` column and a `trip_photos` table. | Cleaner and queryable, but needs a migration and a deploy approval before anything can be shown. |

Claude's call: i now. Moving to ii later is a small migration that copies the JSON across.

## Design

### 1. The reel engine

Split the spike's one file into parts that can be tested without a map:

- `src/lib/reel/track.ts` — pure maths on a route: the path to the high point, cumulative distance,
  position / elevation at a distance, slope over a window, where the route crosses each 500 m line, the
  steepest stretch, share of the climb done at half distance, and the nearest point on the route to a
  marker.
- `src/lib/reel/timeline.ts` — pure: given a time `t` and the trip, return everything to draw (route
  progress, time of day, camera pose, which labels / caption / photo card are showing and how strongly).
  Also returns the list of **beats** with their times, for the Studio timeline, and the total duration
  (time maps to route progress through a table that includes the photo holds, so it is not a fixed 52 s).
- `src/lib/reel/sky.ts` — the time-of-day keyframes (sky, ramp, relief shading).
- `src/components/TripReel.tsx` (the `dynamic` wrapper) and `TripReelImpl.tsx` — the map, the overlay
  and the loading cover. Props: the trip's `route`, `markers`, `title`, `region`, `color`, a `ReelConfig`,
  and a `mode`.

`mode` is one of:

- `studio` — time is controlled from outside (`t` and `onTime`), so the Studio timeline drives it.
- `embed` — plays itself, loops, tap or click toggles pause, reduced-motion shows the title frame with a
  play button.
- `export` — bare frame, no cover, exposes the `frame(t)` promise the capture script uses.

The reel uses the **trip's colour** for the route and accents (default stays the brand lime). Headlamps
stay warm white.

The overlay is laid out with container units so it holds in both a 9:16 frame and a wide frame. In a
wide frame the overlay sits top-left over a full-width map; nothing is letterboxed.

### 2. Data

No schema change until the one migration described below. Types change in `src/lib/db.ts` and
`src/lib/types.ts`:

```ts
// under FlyConfig
reel?: {
  story?: "alpine-start" | "day";  // chosen by the editor; there is no silent default (see Story)
  date?: string;           // "2026-07-14" — the day of the climb; with times, the sky follows the real sun
  opening?: IntroLevel;    // where the reel starts: space, continent, country, region, area or trailhead
  summitMoment?: boolean;  // default true (see Beats)
  span?: "to-high-point" | "full"; // default "to-high-point", like the fly-by
  startClock?: string;     // "01:00" — optional label at the start
  summitClock?: string;    // "07:05" — optional label at the end
  weather?: "clear" | "snow" | "rain";
  units?: "imperial" | "metric" | "both";   // default "both", as the spike shows
  headlamps?: boolean;     // default true
  autoBeats?: boolean;     // milestones + computed captions, default true
  kicker?: string;         // small line above the title
  defaultView?: boolean;   // the embed opens in reel instead of fly-by
  videoUrl?: string;       // an attached rendered video (MP4), offered as "Download video"
  shareImageUrl?: string;  // picture used for link previews; defaults to the first marker photo
  byline?: string;         // "Kaf Adventures" — shown on the share page
  bylineUrl?: string;      // where the byline and the share page's button link to
  ctaLabel?: string;       // e.g. "Book this climb"
};

// SavedMapMarker gains two optional fields
caption?: string;          // one line shown under the overlay when the head reaches the marker
photos?: string[];         // public URLs of uploaded photos, in order (at most 8)
```

**Marker types.** The Studio needs four more: toilet, start of climb, summit register, emergency meetup.
`POI` in `src/lib/types.ts` is shared with the annotation layer, whose `annotations.poi_type` column has
a database CHECK listing the allowed values. So do **not** add to `POI`. Add a `TRIP_POI` map that
spreads `POI` and adds the four, used only by the Studio and the trip players. `emergency meetup` is
marked safety-critical (Claude's call: someone may rely on it in an emergency).

**Photos, up to the demo point (no migration).** Upload from the Studio to the existing `panoramas`
bucket under `trips/<trip id>/<random>.jpg` with the browser client. Resize in the browser to at most
1600 px on the long edge before upload. The marker stores the public URLs, in order; the Studio lets the
editor add several at once, reorder and remove them. Files always get a fresh random name, so nothing is
ever overwritten. Until the migration below, **removing a photo only removes the reference**: the file
stays in storage and stays reachable by its URL. So the demo uses David's own pictures only, and no
guest or client photo is uploaded before the migration is live.

Uploads happen at once; references are saved with the trip's normal Save. A discarded draft therefore
leaves unreferenced files behind, never a saved trip pointing at a missing file.

**Auto-placing a group's photos.** Dropping several photos on the Markers section reads each one's GPS
position with the existing `extractCaptureGeo` (`src/lib/exif.ts`). A photo within 150 m of the route
joins the nearest existing marker within 100 m of it, or creates a new marker of type "Point of interest"
labelled "Photo" at that point on the route. Photos with no GPS, or farther than 150 m, go to an
"Unplaced" tray in the Markers section for the editor to drag onto a marker.

**The one migration (step 5, needs David's approval before `supabase db push`).**

- *Storage.* The migrations in the repo record an **open** upload policy on `panoramas` (no role
  restriction) and the file meant to tighten it, `20260627010828_harden_storage_authenticated.sql`, is
  empty, although `CLAUDE.md` says the bucket is authenticated-write. The live policy must be checked
  first. The migration then states the intended rules in full: insert for signed-in users only; delete
  and update on objects under `trips/` only for `can_manage_trips()`. With that, removing a photo, a
  marker or a trip deletes its files (on Save, after the trip no longer references them), and an attached
  video can be replaced.
- *Unlisted trips and share links.* Today every published trip, with its markers and photo URLs, can be
  read by anyone through the public API (that is the app's public-read model). So "only people with the
  link" cannot be true without a database change. Add `trips.unlisted boolean default false` and
  `trips.share_code text unique` (a random 10-character code from letters and digits with the
  look-alikes removed, about 10^17 possibilities; the share route is rate-limited per visitor); change the public read policy to
  `published and not unlisted` (editors still see everything); add a `security definer` function
  `trip_by_share_code(code)` returning one published trip. The share page reads through that function.
  An unlisted trip has no embed and does not appear in any list.

An attached video goes to the same bucket under `trips/<trip id>/reel-<random>.mp4`.

**Storage budget.** Kaf's instance starts on Supabase's free plan (David's decision, 2026-12-02; Pro
when Mick sees results). Free allows 1 GB stored, 50 MB per file and 5 GB delivered a month; Pro is
$25 a month with 100 GB stored and 250 GB delivered (checked on Supabase's pricing page 2026-12-02).
So:

- Only the resized copy of a photo is stored (1600 px, roughly 0.4 MB each, an estimate). Originals are
  not kept.
- A video is encoded to stay well under 50 MB: the 52 s test reel is 23.5 MB at ffmpeg `-crf 23`
  (it was 55 MB at `-crf 18`, over the free plan's file limit). The Studio refuses a video over 45 MB and
  says why.
- All storage calls go through one small module (`src/lib/trip-media.ts`: upload, remove, public URL), so
  media can move to another store later without touching the Studio or the players.
- The Studio's Share section shows how much the trip's media weighs.

At about 40 MB per group trip (40 photos and one video), 1 GB holds about 25 trips, and 5 GB a month is
about 200 video downloads. Moving to Pro lifts both far past what Kaf is likely to need.

**One trip per group.** A guide who runs the same climb for different groups wants each group to have
its own link with its own photos. The Trips section gets **Duplicate trip**, which copies the route,
markers (without photos or captions) and settings into a new draft. No new concept is needed.

### 3. Story: what kind of day the reel tells

The spike always tells one story: a night start with sunrise on top, a clock from 1:00 to 7:05, and the
words "Headlamps on", "First light" and "Summit". None of that may appear unless someone chose it.

- Turning Reel on for a trip asks the editor to pick a **story**, with no default:
  **Alpine start** (night, headlamps, blue hour, alpenglow and sunrise as the route tops out) or
  **Day** (daylight throughout, no headlamps, no stars).
- **The real day, when it is known.** If the trip has a date and times, the sky is the real one: the sun's
  position for that date, time and place comes from the existing `sunPosition` / `sunTimes` in
  `src/lib/sun.ts`, and drives the sky colours, the light direction, when the headlamps go out and where
  "First light" and "Sunrise" fall. The times come from the GPX file when it carries them (the parser
  already reads them; the stored route gains an optional seconds-from-start on each point, so the reel
  also follows the real pace and rests), otherwise from the date, start time and top-out time the
  editor types. The story picker is then hidden, because the day itself decides.
- With no date, the sky follows the chosen story and the route's progress, as in the spike.
- The **clock** is shown only when the times are known (from the GPX, or both `startClock` and
  `summitClock` filled in). Without GPX times it runs evenly between the two with the route's progress.
- "Headlamps on" and "First light" are automatic captions of the Alpine start story only, timed to the
  sky (lamps appearing, blue hour beginning). The editor chose that story, so they are the editor's words.
- The last automatic caption reads **"Summit" only if a marker of type Summit sits within 150 m of the
  route's high point**; otherwise it reads "High point".
- `span`: by default the reel runs from the start to the route's high point, like the fly-by. "Full"
  plays the whole route (for a traverse); the "share of the climb done" caption is then left out.
- A route with no elevation data cannot be a reel (already covered under the embed).

### 4. Beats: how markers become the story

- Each marker is matched to the nearest point on the route. Within 150 m it is an **on-route beat** at
  that point's progress. Farther away it is a **landmark**: its label shows whenever it is in view during
  the last part of the climb, like a distant peak.
- An on-route marker's label fades in on the terrain as the head comes within about a fifth of the route
  of it, and fades out just after the head passes.
- When the head reaches a marker with a **caption**, the caption shows under the overlay for a few
  seconds of climb. A marker with **photos** pops a tilted card in for the same window. With several
  photos the card is a carousel, and **the climb holds for it**: the route head eases almost to a stop
  while each photo shows for 1.6 s, then moves on. So a reel is 52 s plus 1.6 s per photo beyond the first
  at each marker, and two markers close together play one after the other instead of overlapping. The
  Studio shows the total length and warns past 90 s. When the reel is paused on the share page or embed,
  the viewer can swipe or use arrows, and dots show the count.
  The placeholder "Your photo here" card is Studio-only and never appears publicly.
- **Automatic beats** (when `autoBeats` is on): a label at each 500 m crossing, and captions computed
  from the track (headlamps on, halfway by distance with the share of the climb done, steepest stretch,
  first light, summit). A marker caption wins over an automatic one at the same moment.
- Named peaks on the horizon keep coming from the existing `/api/peaks` route, shown near the top.
- **The opening.** The reel can start from space, a continent, a country, a region, the area or the
  trailhead: the same six levels the fly-by has, flying in to the title frame. Each level above
  "area" adds about a second.
- **The summit moment.** When the head tops out, the reel holds for about four seconds: the headlamps
  arrive one by one, the elevation lands with a pulse, the camera makes a slow quarter turn round the
  top as the light comes up, and the photos on the Summit marker (the group shot) fill the card. No
  confetti by default; it is a toggle.

**Safety rail (protocol 9).** A safety-critical marker (rappel station, anchor, crack system, emergency
meetup) renders in the reel with the dashed-amber unverified treatment and the word "unverified" beside
its label, the same as elsewhere in the app. Captions on those markers are shown as written but the
Studio labels the field "Observation" for them. The slope readout is the average grade of the recorded
track over 120 m, shown with "≈"; the Studio's help text says it is not a measure of the terrain beside
the track.

### 5. The Studio

Full-bleed map behind everything. Four floating glass pieces, using the existing glass tokens:

```
┌────────────────────────────────────────────────────────────────────────────┐
│ ◈ Studio  [ Pico de Orizaba ▾ ] ● Live        [ Fly-by | Reel ]   [ Save • ]│  top bar
│                                                                            │
│ ┌──┐                                             ┌───────────────────────┐ │
│ │▤ │ Trips                                       │ REEL                  │ │
│ │⌇ │ Route            full-bleed 3D map          │ Trailhead   1:00 AM   │ │
│ │◐ │ Look             (in Reel view, the 9:16    │ Summit      7:05 AM   │ │
│ │◎ │ Markers           frame sits centred on a   │ Weather  Clear ❄ ☂    │ │
│ │↗ │ Share             dimmed map)               │ Units    ft · m       │ │
│ │☺ │ Team                                        │ ☑ Headlamps           │ │
│ └──┘                                             │ ☑ Automatic captions  │ │
│ rail                                             └───────────────────────┘ │
│                                                   inspector (one section)  │
│      ┌──────────────────────────────────────────────────────────────┐      │
│      │ ▶  0:14 ───●──────┬──────────┬───────▲──────────┬──── 0:52   │      │
│      │              4,000 M    ▣ photo    steepest    Summit        │      │
│      └──────────────────────────────────────────────────────────────┘      │
│       timeline: play / scrub, one tick per beat, click a tick to jump      │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Top bar.** Trip switcher (the list that is the left column today, as a dropdown with the Live / Draft
  badge and New trip), the Fly-by / Reel view switch, and Save with the unsaved dot.
- **Rail.** Six sections; picking one opens it in the inspector. *Trips* (list, new, delete), *Route*
  (upload / replace, stats, title, region, colour), *Look* (fly-by settings in Fly-by view, reel settings
  in Reel view), *Markers* (list, add, type, caption, photos, the Unplaced tray), *Share* (publish, autoplay, default view,
  embed snippets), *Team* (editors and invites).
- **Inspector.** One panel on the right showing the chosen section. Closable, so the map can be seen whole.
- **Timeline.** Reel view only. Play / pause, scrub, a tick per beat labelled with what it is. Clicking a
  marker's tick selects that marker in the inspector. In Fly-by view the bar shows today's Fly / Stop.
- **Playback.** While playing, the rail and inspector fade back and return on pointer movement or pause.
  The timeline stays.
- **Drop a route anywhere.** Dragging a GPX or GeoJSON file onto the Studio imports it, through the
  parsers that exist today (the file button stays).
- **Every fly-by control stays** (opening level, camera angle, pace, light, sun sweep, colour, autoplay),
  in the Look section when the view is Fly-by.
- **Markers on the map** are added and dragged exactly as today (on the Fly-by map). In Reel view the map
  is not interactive; the Markers section says so and offers "Edit on map", which switches view.
- **Small screens** (under about 900 px wide): the inspector becomes a sheet from the bottom and the rail
  a row of icons above it. The Studio is a desktop tool first; this only has to be usable.
- **Every guard from today's Studio stays**: unsaved-changes prompt before switching trip or leaving, the
  error toast, LIVE warnings on delete and unpublish, no self-revoke, confirm before revoking, Stop.

`TripStudio.tsx` is split while this happens: state and actions in a `useTripStudio` hook, one component
per section, one for the timeline. Behaviour of saving, importing, inviting and deleting does not change.

Look and feel: the existing dark "void" surface, glass panels with the existing blur and border tokens,
the brand lime for the one active thing in each panel, Space Grotesk for numbers and headings. Rounded
panels and pill labels in the spirit of the reference; none of its green palette or wording.

### 6. The embed

- `/embed/[slug]` keeps playing the fly-by by default. `/embed/[slug]?view=reel` plays the reel. A trip
  with `fly.reel.defaultView` set opens in reel without the parameter; `?view=flyby` forces the fly-by.
- The Share section offers three snippets: fly-by (today's), reel tall (9:16, a max width), reel wide.
- The reel embed shows the same small "Panogram" wordmark the fly-by embed does, and keeps Mapbox's logo
  and attribution visible.
- Errors: the existing `not-found.tsx` and `error.tsx` cover it. A trip with no elevation in its route
  cannot make a reel; the embed falls back to the fly-by and the Studio says why.

**On the client's own pages.** David asked for reels as a page hero, in a product page's picture
carousel, and as a section of their own (Kaf's site is a Shopify theme). Three placements, one rule:
**video first, live 3D on request.**

- *Hero.* A muted, looping video of the reel with a still picture shown until it loads, so the page
  stays fast and no map is loaded for every visitor. A "clean" variant leaves out the title frame and
  the overlay so the page's own headline can sit on top.
- *Product carousel.* Shopify's product gallery takes pictures and video files, not embedded pages. The
  exported video goes in as a product video like any other.
- *Own section.* The live, interactive reel in the wide layout, loaded only when the visitor scrolls to
  it or taps "Explore in 3D".

What that needs: the export script renders 9:16, 16:9 and 4:5, with and without the overlay, plus a
still of the title frame; the embed gets `layout=tall|wide` and `chrome=full|clean`; and the snippet
becomes a small custom element, `<panogram-reel code="…" layout="wide">`, which shows the still or
video first and swaps in the live reel on request. For Shopify, one theme section reads the reel's code
from a field on the product, so the section is added to the product template once and each product only
needs its code filled in.

### 7. The share page

`/r/<share code>` — for example `/r/k7pQ2mN9aT` — a public page for one published trip, outside any iframe, meant to be sent to
people. The address is the short random share code, never the trip's slug: slugs come from titles
(`mount-baker`, `mount-baker-2`) and are visible in embeds, so they can be guessed. Duplicate trip always
creates the copy as unlisted with a new code.

- The reel fills the screen (9:16 centred on desktop, full-bleed on a phone), autoplaying once tiles are
  in, with the same reduced-motion rule as the embed. Tap toggles pause.
- Under or beside it: the title, the byline linking to `bylineUrl`, a **Share** button (the device's
  share sheet where it exists, copy-link otherwise), **Download video** when `videoUrl` is set, and the
  optional call-to-action button.
- Link preview: title, a one-line description from the trip's stats, and `shareImageUrl` (or the first
  marker photo, or a default image). Marked `noindex`.
- The Studio's Share section shows the share link with Copy, next to the embed snippets.
- It reads the trip through `trip_by_share_code` (see the migration). A listed trip also gets a share
  page, on its own code.

### 8. Export

Not in the product. The capture script from the spike (headless Chrome stepping `frame(t)` at 30 frames
a second, then ffmpeg) moves to `scripts/reel-export.mjs` with a short usage note (a copy of the spike's script is kept at
`scripts/reel-export.spike.mjs`; it borrows Playwright from another project on David's machine, so the
real one needs its own way to get a browser), and uses
`?view=reel&export=1` on the embed route. It writes a 1080 × 1920 MP4. David runs it locally and
attaches the file to the trip from the Studio's Share section ("Attach video"), which uploads it and
sets `videoUrl`. Photo cards in an exported video show each marker's photos in turn. Before any exported
video is offered for download or posted, Mapbox's terms for video use need checking (open item below).

### 9. Telemetry

New events, added to the union in `src/lib/telemetry.ts` and to wherever `trip_save` is listed in the
vocabulary: `reel_play` (props: surface `studio` or `embed`), `reel_complete` (embed or share page,
first full play only), `trip_photo_add`, `trip_view_switch`, `reel_share` (share page: share or copy),
`reel_video_download`, `trip_duplicate`.

### 10. Removing the spike

When `TripReel` plays the Orizaba trip from the Studio, delete `src/app/lab/`, `ClimbReel.tsx`,
`ClimbReelImpl.tsx` and the marked spike block in `globals.css`.

### 11. Branding

Each client runs their own deployment, so the brand is a setting of the deployment, not of a trip:
a name, a logo (the light-on-dark version) and a link, read from `NEXT_PUBLIC_BRAND_NAME`,
`NEXT_PUBLIC_BRAND_LOGO_URL` and `NEXT_PUBLIC_BRAND_URL`. The logo shows in the Studio's top bar, in the
top-right corner of the reel (so it is in every exported video), and as the byline on the share page.
With none set, the Studio says "Studio" and the reel carries no logo. For Kaf it is their primary white
logo, taken from their own site (Claude's call on the mechanism; David asked for the logo).

## How the code is written

David asked for code that is easy for people to read and easy for an AI coding agent (Claude Code) to
change safely, because clients' people will make changes that way.

- **Pure logic apart from side effects.** Everything in `src/lib/reel/` is plain functions with no map,
  no DOM and no React, each with tests. The components only draw what those functions return.
- **One typed hand-over.** `timeline` returns a `ReelFrame` (camera, sky, route progress, what is
  showing); the renderer takes a `ReelFrame` and nothing else. A change on one side cannot quietly break
  the other.
- **One job per file**, about 200 lines at most. Names use the product's words (beat, story, hold,
  marker), not abbreviations. Comments say why, never what.
- **One source of truth for each list.** Marker types, stories and units are each defined once and
  everything else (menus, validation, labels) is derived from that definition.
- **Studio state in one Zustand store** (`useStudio`): the draft trip, the selected marker, the view, the
  open section, playing or paused. The top bar, rail, inspector, timeline and map all read and change the
  same draft, which today is about twenty `useState` calls in one component. The playhead's time is kept
  out of React state and read by subscription, so nothing re-renders sixty times a second. Rejected:
  React context with a reducer (every consumer re-renders, more ceremony) and Redux (far more than this
  needs). Zustand is a new dependency, so it needs David's OK.
- **No Web Components inside the app.** React already provides the component model here; a second one
  would make the code harder to follow. The one place a custom element would earn its keep is the
  embed snippet (`<panogram-reel code="…">` in place of a raw iframe), which shows a still or video
  first and loads the live reel on request. It is step 7 of this project.
- **No abstraction before its second use.**
- **Written down for the next reader, human or agent:**
  - `src/lib/reel/README.md`: what each file does, how data flows, and the rules that must hold
    (everything is a function of time; the safety rail; nothing shown that nobody entered).
  - Recipes in `CLAUDE.md` for the changes people will actually ask for: add a marker type, add an
    automatic caption, add a story, change the overlay.
  - `docs/decisions/`: one short file per decision (what, why, what was rejected), starting with the
    ones in this document, so a later change does not undo them by accident.
  - The tests double as the specification an agent can run.

## Order of work, and the demo point

1. **Engine**: extract `track`, `timeline`, `sky`; build `TripReel` in `studio` mode with both stories.
   Tests for `track` and `timeline` (pure functions).
2. **Studio shell**: the redesign, with Fly-by view working exactly as today and Reel view showing the
   reel with the timeline and reel settings.
3. **Markers as beats**: captions, the four new types, safety styling in the reel, photo upload, the
   carousel and holds, auto-placing dropped photos.
   → **This is the demo point**: everything David asked to show works from `/studio`. No migration so far.
4. **Embed**: `?view=reel`, default view, snippets, reduced motion, wide layout.
5. **The migration, then the share page**: storage rules, unlisted trips and share codes (David approves
   the push); `/r/<code>`, link preview, Share button, Duplicate trip, real deletion of removed files.
6. **Export script** moved into `scripts/`, Attach video and Download video, spike removed.
7. **On the client's pages**: wide and clean layouts, the three video shapes and the still, the
   `<panogram-reel>` element, and the Shopify section that reads a product's reel code.

Each step leaves `npm run build` and `npm run lint` green. Nothing is pushed to `main` (which deploys)
without David saying so.

**Next project, not this one: the group contributes.** A guide sends a contribute link for a trip; a
guest signs in with an emailed link and uploads photos; uploads wait in a queue; the guide approves each
one before it can appear; approved photos auto-place by GPS like the guide's own. It needs a
contributions table with RLS, a moderation view, and a consent line the guest agrees to. It gets its own
design once this one has shipped.

**Also its own project: conditions.** David asked for real weather, avalanche danger, smoke, wildfires
and terrain slope angle. Two different things hide in that: what the day *was* like (a past trip's
reel) and what it *will* be like (a briefing page before an outing). Likely sources, none of whose
terms, prices or limits have been checked yet: the US National Weather Service and Open-Meteo for
weather at elevation, avalanche.org and the Northwest Avalanche Center for danger ratings, AirNow for
smoke, NASA FIRMS and the US interagency fire data for active fires. Mountain-Forecast has no public
feed that Claude knows of, and its pages are not to be scraped. Terrain slope shading has to be computed
from elevation data whose 30 m grid understates steep ground. All of it falls under the safety rail:
shown as an attributed, dated pointer to the issuing body with a link, never as Panogram's own
judgement, never as "go" or "no go", and a live rating is never baked into a video.

Decided with David on 2026-12-02: the **upcoming-trip briefing comes first**, the past-trip record in
the reel second, and **a person signs off before anything is shown**. The app drafts a briefing from
official feeds; a guide confirms, corrects, annotates or removes each item; each item shows its source
with a link, when it was issued, and who checked it and when; a check expires and the item is then
flagged as not rechecked. Road and park closures come from official alert feeds where they exist (the
state transport department, the National Park Service; terms unchecked). Where no feed exists (WTA trip
reports, forest roads, a call to a ranger station) the guide writes the note by hand with a link to
where it came from; hikers' reports are not pulled in automatically.

## Left to the builder

- Exact panel sizes, spacing, icon drawings, easing curves and fade timings.
- How the camera frames a wide embed (the spike only tuned 9:16).
- The component and hook boundaries inside the Studio beyond the split named above.
- Test tooling (the repo has none configured today; pick the lightest thing that runs pure-function tests).
- Wording of help text and empty states, in plain language.

## Calls made after review (Claude's, for David to check)

- The demo is reached with no migration by never overwriting or deleting stored files; real deletion and
  private links arrive together in one migration at step 5.
- Share links use a short random code, not the trip's slug, and group trips are unlisted.
- The editor must choose the story; nothing about time of day is shown by default.
- With a date and times (from the GPX or typed), the sky follows the real sun for that place; without
  them it follows the chosen story. (Changed after David asked for real sunrise and sunset.)
- The climb holds for photos, so a reel's length grows with its photos.
- "Summit" is only said when a Summit marker is at the high point.

## Open items for David

1. **Check the live upload rule on the `panoramas` bucket.** The repo's migrations say anyone can upload
   and the file that was meant to restrict it to signed-in users is empty. If the live database matches
   the repo, anonymous uploads are open on production today, whatever this project does.
2. **One production database change at step 5** (storage rules, unlisted trips, share codes). Nothing
   before the demo needs it. Approve it when we get there, or say now if you want it sooner.
3. **The Studio layout reverses an earlier choice** ("controls in a bar below a clean map"). This design
   assumes the reference video means you now want floating panels, with the map kept clean during
   playback. Say if that is wrong.
4. **Mapbox and exported video.** Their terms for video made from their maps have not been checked. This
   has to be settled before Download video is switched on or Mick posts a reel; it does not block the
   demo.
5. **Guests' photos on shared links.** Even unlisted, anyone holding the link sees the photos. Getting
   guests' permission is the client's job; the proposal to Kaf should say so. Say if you want something
   stronger, such as links that expire.
6. **Kaf's own deployment.** This is built in Panogram (Unakin's code). Kaf gets it when their instance is
   deployed from the same code; nothing here is Kaf-specific.
