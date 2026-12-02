import { describe, expect, it } from "vitest";
import { cardAt, scheduleCards } from "./cards";

describe("photo cards", () => {
  it("holds a lone card for each photo after its first", () => { const { pacing, cards } = scheduleCards(40, [{ p: 0.3, photos: ["a", "b", "c"] }], 1.6); expect(pacing.climbS).toBeCloseTo(43.2); expect(cards[0].stepFromS).toBe(pacing.holds[0].startS); });
  it("makes a card that arrives while another is up wait, and hold for all its photos", () => {
    const { pacing, cards } = scheduleCards(40, [{ p: 0.3, photos: ["a", "b"] }, { p: 0.31, photos: ["c", "d"] }], 1.6);
    expect(pacing.climbS).toBeCloseTo(40 + 1.6 + 3.2);
    expect(cards[1].fromS).toBe(cards[0].toS);
    expect(cardAt(cards, 0.385, cards[1].fromS + 2, 1.6)).toMatchObject({ photos: ["c", "d"], index: 1, opacity: 1 });
  });
  it("ends a card that reaches the top with the climb, fading over the last 0.4 s", () => {
    const { pacing, cards } = scheduleCards(40, [{ p: 0.95, photos: ["x"] }], 1.6);
    expect(cards[0].toS).toBe(pacing.climbS);
    expect(cardAt(cards, 1, pacing.climbS - 0.2, 1.6)?.opacity).toBeCloseTo(0.5);
    expect(cardAt(cards, 1, pacing.climbS, 1.6)).toBeNull();
  });
});
