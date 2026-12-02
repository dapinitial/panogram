# 0007 — A photo's link out (2026-12-02)

**Decided.** Any photo in a trip may carry one link: `fly.reel.photoLinks`, the photo's URL → a full `https://`
address of at most 500 characters (`src/lib/reel/photo-links.ts`). The Studio sets it with a "Link" control on each
photo in the Markers panel. While that photo is on the film's card, the card shows "See more ↗": a plain link that
opens a new tab (`rel="noopener noreferrer"`), pauses the film, and never toggles play or steps the card. Studio and
embed draw it; export never does.

**Why.** The owner's photos are a sample; the album or the video is elsewhere. One link per photo, on the photo,
is the smallest thing that gets a viewer there without leaving the film behind by accident.

**Safety.** https only: no `http:`, `javascript:`, `data:` or bare words, refused in the field with "Enter a full
https:// address.". The same check runs again where the link is drawn, so an edited or old trip's JSON cannot draw
anything else. The link sits in the print's top right, clear of the unverified mark (above the print, left), the
step arrows and the dots, and its press area grows upward only on its right part, so it never covers the mark
(protocol 9). Telemetry counts set and removed (`trip_photo_link`, `{on}`), never the address.

**Keyed by the photo's URL.** Moving a photo between markers and Unplaced needs no change; removing its last copy
drops its link; a save drops links of photos no longer in the trip, and re-keys a link when a photo kept on this
computer is uploaded and gets its storage URL.

**Rejected.** A link per marker (a marker's photos may point to different places). A link field in the marker's
caption (captions are drawn as text over the map, not pressable). Opening in the same tab (the embed is an iframe
on someone else's page). Showing the link in export (a video cannot be tapped).

**Unchanged.** A trip with no valid link draws exactly the card it always did: the embed's DOM is the same.

## Events added since the init migration

The init migration's comment block names the event vocabulary, and an applied migration is never edited, so
names added since are written down here. The full list the code may send is `EventName` in
`src/lib/telemetry.ts`. Props are counts and choices only: never a file name, URL, link or position.

| Event | Props | Sent when |
|---|---|---|
| `trip_photo_add` | `count`, `placed`, `from`: `panel` · `marker` · `drop` · `here` | photos are added to a trip, whichever way they came in |
| `trip_photo_place` | `how`: `here` · `timeline` · `film` · `map` | a photo already in the trip is placed from the tray or moved to the playhead |
| `trip_photo_link` | `on` (true: set or changed, false: removed) | a photo's link is set or removed |
| `trip_reel_camera` | `camera`: `close` · `flyby` | the reel's camera is chosen |
| `trip_reel_style` | `on`, `from` (which panel the switch was in) | the embed's "Reel style" switch is turned |

Older Studio events not in the init block either: `trip_save`, `trip_view_switch`, `trip_marker_caption`,
`reel_play` (`surface`).
