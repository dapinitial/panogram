// The climb's pace: reel seconds ↔ route progress, with the photo holds built in.
// Built once per timeline; progressAt and timeOf are cheap enough for every frame.

/** The spike's curve: route progress (0..1) at share u (0..1) of the moving time. Near-constant pace, soft ends. */
export function climbCurve(u: number): number {
  if (u >= 1) return 1; // exactly the top, so "at the top" tests hold
  if (u <= 0) return 0;
  return u * 0.7 + ((1 - Math.cos(Math.PI * u)) / 2) * 0.3;
}

/** The share of moving time at which the curve reaches p (never past it, so progress cannot step backwards). */
function shareOf(p: number): number {
  if (p >= 1) return 1;
  if (p <= 0) return 0;
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (climbCurve(mid) < p) lo = mid; else hi = mid; }
  return lo;
}

/** A pause at progress p lasting s seconds, placed at startS seconds into the climb. */
export type PlacedHold = { p: number; s: number; startS: number; movingS: number };
export type Pacing = {
  climbS: number; // moving time plus every hold
  holds: PlacedHold[]; // in the caller's order, each placed in time
  progressAt(tau: number): number; // tau: seconds since the climb began
  timeOf(p: number): number; // first second (since the climb began) at which progress reaches p
};

/**
 * Holds are sorted by progress (stable, so equal progress keeps the caller's order) and
 * play one after another: a hold at the same progress as an earlier one starts when it ends.
 */
export function buildPacing(movingS: number, holds: { p: number; s: number }[]): Pacing {
  let pushed = 0;
  const byCaller: PlacedHold[] = new Array(holds.length);
  const placed: PlacedHold[] = holds
    .map((h, i) => ({ ...h, i }))
    .sort((a, b) => a.p - b.p || a.i - b.i)
    .map((h) => {
      const m = shareOf(h.p) * movingS;
      const out = { p: h.p, s: h.s, movingS: m, startS: m + pushed };
      pushed += h.s;
      return (byCaller[h.i] = out);
    });

  const progressAt = (tau: number): number => {
    let before = 0;
    for (const h of placed) {
      if (tau < h.startS) break;
      // During a hold the head stands where the curve put it, the same number every frame.
      if (tau < h.startS + h.s) return climbCurve(h.movingS / movingS);
      before += h.s;
    }
    return climbCurve(Math.min(tau - before, movingS) / movingS);
  };

  const timeOf = (p: number): number => {
    const m = shareOf(p) * movingS;
    // Holds that start strictly earlier in moving time have already played.
    return m + placed.filter((h) => h.movingS < m).reduce((a, h) => a + h.s, 0);
  };

  return { climbS: movingS + pushed, holds: byCaller, progressAt, timeOf };
}
