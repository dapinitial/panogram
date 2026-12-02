# 0006 — The fly-by's camera in the reel (2026-12-02)

**Decided.** The reel gains a second camera, the fly-by's (`fly.reel.camera = "flyby"`, `camera-flyby.ts`), chosen
per trip in the Studio ("Close" or "Fly-by"). With Reel style on, the embed is the fly-by's flight under the reel's overlay.

**Why.** One overlay and one safety rail for both films; the owner asked for the reel's look on the fly-by's flight.

**Rejected.** Drawing the reel's overlay over the fly-by player (two engines, a second copy of the safety rail, no export). Replacing the fly-by player now (it is live on a client's site).

**The Studio's Fly-by view shows what the embed plays.** "Reel style" sits at the top of its Look panel too (one
component with Share's); on, it also picks the Fly-by camera, and the stage shows the reel filling the free space,
the shape of the iframe, with Reel view's timeline. Off removes only the switch: the camera choice stays.

**Next.** Retire the old fly-by player once this camera matches it and viewers can look around when paused.
