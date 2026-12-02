# The reel engine

A reel is a short vertical film of a trip: the map flies in to a title, drops to the trailhead,
follows the route up to its high point with the trip's markers, captions and photos along the way,
and holds on the top. This folder is the pure half of it: plain functions with no map, no DOM and
no React, tested by the `*.test.ts` files beside them (`npm test`): every file has its own test
except `types.ts` (types and defaults) and `fixtures.ts` (test data); `camera.ts`'s poses are
checked through `timeline.test.ts`, its wide-frame padding in `camera.test.ts`; the fly-by camera in
`camera-flyby.test.ts` and `timeline-flyby.test.ts`. The drawing half lives in
`src/components/reel/`; the Studio's controls for it in `src/components/studio/`.

## How data flows

```
route (trip.route) ─► track ─► beats ─► timeline ─► frame(t) ─► renderer
                       │         ▲          ▲
           markers ────┘─────────┘          │
           reel settings (trip.fly.reel) ───┘
```

1. **track** (`track.ts`): the route joined into one line, gaps in elevation filled, cut at the
   high point (or kept whole when `span` is `"full"`). Distance, elevation, slope, 500 m crossings,
   the steepest stretch and the nearest point to a marker are all read from it. No elevation, no reel.
2. **beats** (`beats.ts`): the story's moments. Each marker within 150 m of the route becomes a
   label (plus its caption and photo card, if any); farther away it is a landmark seen near the top.
   Automatic beats (500 m crossings, halfway, steepest stretch, "Headlamps on", "First light", and
   "Summit" or "High point") are only made when the track or the editor's choices prove them.
3. **timeline** (`timeline.ts`): `buildTimeline` works everything out once, including the photo
   holds (`pacing.ts`, `cards.ts`), the light (`sky.ts`, or the real sun via `clock.ts` and
   `src/lib/sun.ts` when a date and both times are entered) and the camera (`camera.ts`). It returns
   the length, the beats with their times (the Studio's timeline ticks) and `frame(t)`. Photo cards
   and captions fade in by time once their place is reached (progress stops at the top, so a fade by
   progress would hide one there). Without a time zone from the editor, the real sun's zone is guessed
   once from where the route starts (`utcOffsetMin` in `clock.ts`, also what the Studio shows): whole
   hours by longitude, with no daylight saving, so it can be an hour out.
4. **frame** (`ReelFrame` in `types.ts`): everything on screen at second `t`. It is the one hand-over
   between the two halves: everything the film shows about the trip reaches the renderer in a
   `ReelFrame`. Two things come from elsewhere: the deployment's logo (`BRAND` in `src/lib/brand.ts`)
   and the named peaks on the horizon (fetched from `/api/peaks`, see rule 3); their fade still
   follows the frame.
5. **renderer** (`src/components/reel/`): `TripReelImpl.tsx` picks which `t` to show (from the
   Studio's `playhead.ts`, or its own clock in the embed) and passes the frame to `reel-map.ts` (map,
   sky, route, lamps), `ReelPins.ts` (labels on the terrain, placed by `pin-place.ts`) and
   `ReelOverlay.tsx` (title, HUD, caption, photo card, brand logo).

## Any frame shape

The same reel plays tall (9:16, the Studio and `/embed/<slug>/reel`) and wide (`/embed/<slug>` with
"Reel style" on or `?view=reel`, see `embed-view.ts`; `/lab/reel?wide=1`). The map always fills the frame; the overlay sits in two
columns as wide as a 9:16 frame of the frame's height, at least 380 px and never wider than the frame
(`.reel-col` in `globals.css`, the same sum as `columnWidth` in `camera.ts`): title, HUD and caption on
the left, photo card and logo on the right. The floor keeps type readable in the snippet's 540 px
iframe; the safety marks (a caption's dashed amber, the card's tag) never go under 9 px either.
At 9:16 and narrower both columns are the whole frame, so the tall reel is unchanged; wider, the
camera pads its left side (`leftPad`, none under 2 px) so the head of the route sits in the open part of the frame
(the Close camera; the Fly-by camera keeps the head mid-frame, as the fly-by does: `padLeft` 0, `framePadding`).
In every shape, tall included, the pins keep a safety label's "unverified" mark clear of the HUD, the
brand logo and Mapbox's corner logo and attribution (`ReelPins.ts`, `AVOID`). Two more rules
(`pin-place.ts`): while a caption shows, no label's words lie on its text (`clear`), and while the HUD shows, none lie
on the HUD's own text (`words`, `hud-text.ts`: place and clock, the big elevation, gained and walked, a thin band round
the profile's line, the slope), the text's own boxes, never the HUD's whole box, which is most of the upper frame.
Whenever a label's words hide, for any reason, its dot stays (a critical one as its dashed amber ring) unless its point
is out of the shot or on a showing caption's text: the HUD's text stops words only, since it carries no safety mark.
An ordinary label's words and dot may still lie in the HUD's empty parts, by the logo and the corners.

## Two cameras

The reel has two cameras, chosen per trip (`camera` in `ReelConfig`, the Look panel's "Camera" pills).
**Close** (no key, `camera.ts`): low, near the horizon, close behind the climber. **Fly-by** (`"flyby"`,
`camera-flyby.ts`): the fly-by's own flight from `src/lib/fly-tour.ts`, a steep bird's-eye chase over the head at the
trip's angle (`fly.pitch`, handed to `buildTimeline` as `flyPitch`, never copied into `fly.reel`), then one slow
circle above the top that pulls back (the summit phase lasts at least the fly-by's 12.1 s). Its framing is the
fly-by's: the same zoom in every frame shape, and the head in the middle of the frame, with no padding (measured side
by side with the embed's fly-by at 1100 x 540 and 1280 x 720). The opening and title are
the same for both. **A camera is stateless**: its pose is a function of progress (and the summit's share of time)
alone. The fly-by smooths its bearing with a running filter; here the heading is a table worked out once from the
track (`flybyHeading`), so scrubbing and the out-of-order export see what playing sees. Both cameras carry the same
overlay and the same safety rail.

The Studio's Fly-by view shows what the embed plays: with "Reel style" on, its stage is this reel filling the free
space (the wide shape of the iframe) with the Fly-by camera chosen, and Reel view shows the same film tall
(`stageFor` in `src/components/studio/reel-style.ts`).

## Photo links

A photo may carry a link out to where its owner keeps the rest (an album, a video): `photoLinks` in
`ReelConfig`, the photo's URL → a full `https://` address of at most 500 characters (`photo-links.ts`).
Keyed by the photo, so moving a photo between markers and Unplaced needs nothing; removing a photo's last
copy drops its link, and a save drops links of photos no longer in the trip. The check runs where the link
is typed and again where it is drawn (`drawnLinks`, `linkFor`): a saved trip's JSON is not trusted. While a
linked photo is on the card, the card shows "See more ↗", a link opening a new tab, in the Studio and the
embed, never in export. A trip with no valid link draws exactly the card it always did. Why:
`docs/decisions/0007-photo-links.md`.

## Files

| File | What it does |
|---|---|
| `types.ts` | `ReelConfig` (the settings stored in `trip.fly.reel`), its defaults, `ReelFrame`, `Timeline` |
| `ready.ts` | Whether a saved trip can play with no editor present (a route that climbs and a story or a real day), and if not why, in the editor's words (`reelBlocker`, `routeBlocker`: the one source of those sentences). The public reel pages ask this |
| `embed-view.ts` | Which film the trip's embed URL plays: `?view=`, then the Studio's "Reel style" switch, and always the fly-by when the trip cannot play a reel; `embedChange`, whether a save would switch a live embed's film or its reel's camera (the Studio warns) |
| `track.ts` | Maths on the route: distance, elevation, slope, crossings, steepest stretch, nearest point, heading |
| `beats.ts` | Markers and automatic captions turned into ordered beats; the 150 m on-route rule |
| `pacing.ts` | Reel seconds to route progress and back, with the photo holds built in |
| `cards.ts` | When each photo card is on screen and which photo it shows |
| `carousel.ts` | A paused viewer stepping through a card without moving the playhead |
| `timeline.ts` | `buildTimeline` and `frame(t)`; the timings (`TIMING`) and the long-reel warning |
| `sky.ts` | Sky colours as a function of time of day; each story's light |
| `clock.ts` | The on-screen clock and the real day, only from times the editor typed |
| `camera.ts` | Camera poses for the opening, title, climb and summit; the overlay's column width and the camera's left padding in a wide frame |
| `camera-flyby.ts` | The fly-by's camera: `flybyHeading` (the stateless smoothed bearing), `flybyPitch` (the trip's angle, clamped), `flybyCamera` (`climb(p)`, `summit(u)`) |
| `playhead.ts` | The reel's clock, outside React, read by subscription |
| `pin-place.ts` | Which side of its dot a label goes, or whether it is hidden |
| `photo-place.ts` | Where an added photo goes (by its position, or the playhead's): an existing marker, a new one, or Unplaced, and which were turned away by a full marker |
| `here.ts` | The route position at a reel second (`hereAt`): where "Add photo here" and "Place here" put a photo |
| `photo-links.ts` | A photo's optional link: the https-only check, the link drawn for a photo, setting, pruning and re-keying links |
| `fixtures.ts` | A test route with an answer you can check by eye |

## Three rules that must hold

1. **Everything is a function of time.** What is on screen at second `t` comes from `frame(t)` and
   nothing else: no animation timers, no CSS animations that run on their own, no state carried from
   the previous frame. `frame` takes any number: one that is not finite (NaN, ±Infinity) shows the
   first frame. The exceptions, each small and none of them about the trip:
   - the loading cover's bar (not part of the film);
   - a 0.15 s opacity transition on terrain labels (`.reel-pin`), which softens their fades in playback;
   - the snow and rain (`setWeather` in `src/components/reel/reel-map.ts`): Mapbox's own particles,
     which move on the map's clock, not the reel's. **Exported frames with weather are not
     reproducible frame for frame**: two exports of the same instant show different flakes or drops;
   - which side of its dot a label sits on (`ReelPins.ts`): `pin-place.ts` keeps the side the label
     had on the previous paint unless it no longer fits, so a label does not flip back and forth.
     Scrubbing straight to an instant can put a label on the other side from playing up to it. Labels
     are measured again when web fonts arrive, so the unverified mark always fits whole.

   Playing, scrubbing and frame-by-frame export otherwise always agree.
2. **The safety rail** (`CLAUDE.md` protocol 9). A marker whose type is safety-critical
   (`safetyCritical` in `src/lib/trip-poi.ts`) is flagged `unverified` on all its beats. Its label
   carries the word "unverified" in its own element, which is never shortened; if the whole mark
   cannot fit inside the frame, clear of the HUD and the logo, `pin-place.ts` hides the label's words rather
   than show them without the mark; its dashed amber dot stays on the terrain. Its caption ends "· unverified" and is drawn in amber with a dashed
   underline; its photo card is drawn unverified (a dashed amber outline and the mark). Never "attempt this" wording.
3. **Nothing shown that nobody entered.** No clock unless both times were typed; no night, headlamps
   or sunrise unless the editor chose the Alpine start story (or the real day says so); "Summit" only
   when a Summit marker sits within 150 m of the high point, otherwise "High point"; no share of the
   climb or steepest stretch for a route whose elevation cannot prove them. When in doubt, show less.
   **The one exception:** up to four named peaks near the horizon at the top (over 3,000 m, more than
   2.5 km from the high point), names only, from OpenStreetMap through `/api/peaks`. They are map data
   about the landscape, not a statement about the trip or the route, and never safety-critical. They
   must never grow into a fetched claim about the route, conditions, difficulty or anything a life
   hangs from. To remove them: `createPeakPins` in `src/components/reel/ReelPins.ts` and its call in
   `src/components/reel/TripReelImpl.tsx`.

When you change something here, add or change the test first: the tests are the specification.
