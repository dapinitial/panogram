// Which photo a reel card shows: the timeline's (ReelFrame.card.index), unless the viewer stepped
// through the card while the reel was paused. Stepping never touches the playhead, so it is held
// here, and only while the timeline still shows that card at that step: once the reel moves on
// (or another card comes up) the timeline decides again.

type Card = { photos: string[]; index: number };

export function createCarousel() {
  let manual: { key: string; base: number; index: number } | null = null;
  const keyOf = (c: Card) => c.photos.join("\n");
  const index = (c: Card): number => {
    if (manual && (manual.key !== keyOf(c) || manual.base !== c.index)) manual = null;
    return manual?.index ?? c.index;
  };
  return {
    index,
    /** One photo on (+1) or back (-1), wrapping round. */
    step(c: Card, by: 1 | -1) {
      const n = c.photos.length;
      if (n < 2) return;
      manual = { key: keyOf(c), base: c.index, index: (index(c) + by + n) % n };
    },
    reset() { manual = null; },
  };
}
