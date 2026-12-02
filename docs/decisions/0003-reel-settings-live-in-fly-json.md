# 0003 — Reel settings live in the trip's existing JSON (2026-12-02)

**Decided.** A trip's reel settings are stored under `fly.reel` in the `trips.fly` JSON column
(`ReelConfig` in `src/lib/reel/types.ts`). A marker's caption and photo URLs are stored on the marker
object in `trips.markers`. Photos not yet placed are kept in `fly.reel.unplacedPhotos`.

**Why.** No migration was needed, so the reel and the new Studio could be shown without a production
database change. Moving later is a small migration that copies the JSON across.

**Rejected.** A new `trips.reel` column and a `trip_photos` table: cleaner and queryable, but it needs
a migration and a production deploy before anything can be shown. `fly.reel` is an odd home for reel
settings; that is the accepted cost.
