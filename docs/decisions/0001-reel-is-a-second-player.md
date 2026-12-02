# 0001 — The reel is a second player beside the fly-by (2026-12-02)

**Decided.** The reel is its own player (`src/components/reel/TripReel`, engine in `src/lib/reel/`) on a
hand-built Mapbox style. It plays the same trip (route and markers) as the fly-by. The fly-by
(`src/lib/fly-tour.ts`, `TripGlobe`) and the `/embed/[slug]` page are not changed by it.

**Why.** The reel's look re-colours the satellite imagery through a colour ramp, which Mapbox Standard
cannot do. Live embeds of the fly-by already run on clients' sites; keeping the reel apart means no
reel change can break them, and each player can change on its own.

**Rejected.** Adding the reel's night, headlamps and overlay to the fly-by (one player, but the wrong
map style, and every change risks the live embed). Replacing the fly-by with the reel (breaks the
live embed and loses the from-space opening).
