# 0005 — One embed URL, two styles (2026-12-02)

**Decided.** `/embed/<slug>` plays the fly-by, or the trip's reel filling the whole frame when the
Studio's "Reel style" switch is on (`fly.reel.defaultView = "reel"`) and the saved trip can play a reel.
`?view=reel` asks for the reel, `?view=flyby` forces the fly-by; a trip that cannot play a reel always
gets the fly-by (`embedView` in `src/lib/reel/embed-view.ts`). `/embed/<slug>/reel` stays the tall 9:16 page.

**Why.** The client's website already holds the iframe; flipping a switch in the Studio changes the
style without anyone touching their site, and turning it off brings the fly-by back the same way.

**Rejected.** A second embed URL as the only way to get the reel (every page would need its snippet
replaced). Restyling the fly-by player itself to look like a reel (two looks in one player, and the
live fly-by embed would change under the client).
