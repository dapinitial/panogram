// The climb's photo cards: when each is on screen, which photo it shows, and the holds
// that give every photo its time. The pace itself (time ↔ progress) is pacing.ts.
import { buildPacing, type Pacing } from "./pacing";

const CARD_HOLD = 0.085, CARD_FADE = 0.01, PHOTO_LEAD = 0.04; // in progress, from the spike
const MIN_PHOTO_S = 1; // no photo is on screen for less than this
/**
 * Fades measured in seconds: every card's fade-in (progress stands still in a hold and stops at the
 * top, so a fade by progress could leave a card at the top invisible), a card leaving at the end of
 * the climb, and the summit moment's card.
 */
export const CARD_FADE_S = 0.4;

/** A card placed in climb time: on screen over [fromS, toS), photos stepping every stepS from stepFromS. */
export type PlacedCard = {
  photos: string[]; p: number; fromS: number; toS: number; stepFromS: number;
  unverified?: boolean; // a safety-critical marker's card (protocol 9)
  fadesIn: boolean; // false: a straight cut from the card before it
  fadeOutP: number | null; // progress where it fades out over CARD_FADE; null: a straight cut to the next card
  endsWithClimb: boolean; // its window reaches the top, so it fades out over the climb's last CARD_FADE_S instead
};

/**
 * Lay out the climb's photo cards and the pace they need (cards in beat order).
 * A card stands alone over [p, p + 0.085] of progress and holds the climb at p + 0.04 for every
 * photo after its first; its last photo shows while the climb moves on (if there is too little
 * climb left for a second of it, it holds for that photo too). A card whose p comes before the
 * card on screen has finished waits: it appears where that one ends and holds for all of its photos,
 * since its first has no moving time. Waiting cards play one after another, each until the next starts.
 * No card outlives the climb: one whose window reaches the top leaves as the climb ends, whatever
 * follows (summit moment or not), so it can never cut against or come back after the summit's card.
 */
export function scheduleCards(movingS: number, cards: { p: number; photos: string[]; unverified?: boolean }[], stepS: number): { pacing: Pacing; cards: PlacedCard[] } {
  const moving = buildPacing(movingS, []);
  let endP = -1; // where the card(s) now on screen end, in progress
  const plan = cards.map((c, i) => {
    const n = c.photos.length;
    if (c.p <= endP) return { ...c, waits: true, holdP: endP, holdS: stepS * n };
    endP = Math.min(c.p + CARD_HOLD, 1);
    const holdP = Math.min(c.p + PHOTO_LEAD, 1);
    // A card that leaves with the climb (no card waiting behind it) fades out over its last
    // CARD_FADE_S: that time is not its last photo's, so the hold that photo may need covers it too.
    const leaveS = endP >= 1 && (cards[i + 1]?.p ?? 2) > endP ? CARD_FADE_S : 0;
    const tailS = moving.timeOf(endP) - moving.timeOf(holdP) - leaveS;
    const holdLast = n > 0 && tailS < MIN_PHOTO_S;
    return { ...c, waits: false, holdP, holdS: stepS * Math.max(0, holdLast ? n : n - 1) + (holdLast ? leaveS : 0) };
  });
  const pacing = buildPacing(movingS, plan.map((c) => ({ p: c.holdP, s: c.holdS })));
  const placed = plan.map((c, i): PlacedCard => {
    const hold = pacing.holds[i], nextWaits = plan[i + 1]?.waits ?? false;
    const fromS = c.waits ? hold.startS : pacing.timeOf(c.p);
    const fadeOutP = nextWaits ? null : c.waits ? c.holdP + CARD_FADE : c.p + CARD_HOLD;
    const endsWithClimb = fadeOutP !== null && fadeOutP >= 1;
    const toS = nextWaits ? pacing.holds[i + 1].startS : endsWithClimb ? pacing.climbS : pacing.timeOf(fadeOutP as number);
    return { photos: c.photos, p: c.p, ...(c.unverified ? { unverified: true } : {}), fromS, toS, stepFromS: hold.startS, fadesIn: !c.waits, fadeOutP, endsWithClimb };
  });
  return { pacing, cards: placed };
}

/** The one card on screen at climb second tau and progress p (the latest to appear wins a fade overlap). */
export function cardAt(cards: PlacedCard[], p: number, tau: number, stepS: number): { photos: string[]; index: number; opacity: number; unverified?: boolean } | null {
  let c: PlacedCard | null = null;
  for (const x of cards) if (tau >= x.fromS && tau < x.toS && (!c || x.fromS >= c.fromS)) c = x;
  if (!c) return null;
  const k = Math.min(1,
    c.fadesIn ? (tau - c.fromS) / CARD_FADE_S : 1,
    // Progress stops at the top (and stands still in a hold there), so a card that reaches it fades out by time.
    c.endsWithClimb ? (c.toS - tau) / CARD_FADE_S : c.fadeOutP === null ? 1 : (c.fadeOutP - p) / CARD_FADE);
  const index = Math.min(Math.max(0, c.photos.length - 1), Math.max(0, Math.floor((tau - c.stepFromS) / stepS)));
  return { photos: c.photos, index, opacity: Math.min(1, Math.max(0, k)), ...(c.unverified ? { unverified: true } : {}) };
}
