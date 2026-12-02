# 0004 — The reel shows nothing that nobody entered (2026-12-02)

**Decided.** The reel shows only what an editor entered or the track proves: no default story (Alpine
start or Day must be chosen unless a date and both times are typed), a clock only from typed times,
"Summit" only with a Summit marker within 150 m of the high point (else "High point"). Safety-critical
markers always show as unverified (protocol 9); a label that cannot show its mark is hidden.
**One exception:** up to four named peaks on the horizon at the top, names only, from OpenStreetMap
via `/api/peaks` (`createPeakPins` in `src/components/reel/ReelPins.ts`, called in `TripReelImpl.tsx`).

**Why.** A reel is shared as a record of a real day; an invented sunrise, time or summit is a false
claim. The peak names are map data about the landscape, not a claim about the trip, never safety-critical.

**Rejected.** A night start with sunrise on top by default (the first prototype). Any fetched claim
about the route, conditions, difficulty or anything a life hangs from: the peak names must not grow into one.
