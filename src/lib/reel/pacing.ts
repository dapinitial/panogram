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

// ── Photo cards: when each is on screen, and the holds that give every photo its time.

const CARD_HOLD = 0.085, CARD_FADE = 0.01, PHOTO_LEAD = 0.04; // in progress, from the spike
const MIN_PHOTO_S = 1; // no photo is on screen for less than this

/** A card placed in climb time: on screen over [fromS, toS), photos stepping every stepS from stepFromS. */
export type PlacedCard = {
  photos: string[]; p: number; fromS: number; toS: number; stepFromS: number;
  fadeInP: number | null; fadeOutP: number | null; // progress where it fades in / out over CARD_FADE; null: a straight cut to or from a neighbour
};

/**
 * Lay out the climb's photo cards and the pace they need (cards in beat order).
 * A card stands alone over [p, p + 0.085] of progress and holds the climb at p + 0.04 for every
 * photo after its first; its last photo shows while the climb moves on (if there is too little
 * climb left for a second of it, it holds for that photo too). A card whose p comes before the
 * card on screen has finished waits: it appears where that one ends and holds for all of its photos,
 * since its first has no moving time. Waiting cards play one after another, each until the next starts.
 */
export function scheduleCards(movingS: number, cards: { p: number; photos: string[] }[], stepS: number): { pacing: Pacing; cards: PlacedCard[] } {
  const moving = buildPacing(movingS, []);
  let endP = -1; // where the card(s) now on screen end, in progress
  const plan = cards.map((c) => {
    const n = c.photos.length;
    if (c.p <= endP) return { ...c, waits: true, holdP: endP, holdS: stepS * n };
    endP = Math.min(c.p + CARD_HOLD, 1);
    const holdP = Math.min(c.p + PHOTO_LEAD, 1);
    const tailS = moving.timeOf(endP) - moving.timeOf(holdP);
    return { ...c, waits: false, holdP, holdS: stepS * Math.max(0, tailS >= MIN_PHOTO_S ? n - 1 : n) };
  });
  const pacing = buildPacing(movingS, plan.map((c) => ({ p: c.holdP, s: c.holdS })));
  const until = (p: number) => (p >= 1 ? Infinity : pacing.timeOf(p)); // past the top a card stays until the phase hides it
  const placed = plan.map((c, i): PlacedCard => {
    const hold = pacing.holds[i], nextWaits = plan[i + 1]?.waits ?? false;
    const fromS = c.waits ? hold.startS : pacing.timeOf(c.p);
    const fadeOutP = nextWaits ? null : c.waits ? c.holdP + CARD_FADE : c.p + CARD_HOLD;
    const toS = nextWaits ? pacing.holds[i + 1].startS : until(fadeOutP as number);
    return { photos: c.photos, p: c.p, fromS, toS, stepFromS: hold.startS, fadeInP: c.waits ? null : c.p, fadeOutP };
  });
  return { pacing, cards: placed };
}

/** The one card on screen at climb second tau and progress p (the latest to appear wins a fade overlap). */
export function cardAt(cards: PlacedCard[], p: number, tau: number, stepS: number): { photos: string[]; index: number; opacity: number } | null {
  let c: PlacedCard | null = null;
  for (const x of cards) if (tau >= x.fromS && tau < x.toS && (!c || x.fromS >= c.fromS)) c = x;
  if (!c) return null;
  const k = Math.min(1, c.fadeInP === null ? 1 : (p - c.fadeInP) / CARD_FADE, c.fadeOutP === null ? 1 : (c.fadeOutP - p) / CARD_FADE);
  const index = Math.min(Math.max(0, c.photos.length - 1), Math.max(0, Math.floor((tau - c.stepFromS) / stepS)));
  return { photos: c.photos, index, opacity: Math.min(1, Math.max(0, k)) };
}
