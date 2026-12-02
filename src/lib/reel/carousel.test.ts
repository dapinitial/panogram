import { describe, expect, it } from "vitest";
import { createCarousel } from "./carousel";

const card = (index: number, photos = ["a", "b", "c"]) => ({ photos, index });

describe("photo card carousel", () => {
  it("shows the timeline's photo until someone steps", () => expect(createCarousel().index(card(1))).toBe(1));
  it("steps both ways and wraps round", () => {
    const c = createCarousel();
    c.step(card(0), 1); expect(c.index(card(0))).toBe(1);
    c.step(card(0), 1); c.step(card(0), 1); expect(c.index(card(0))).toBe(0);
    c.step(card(0), -1); expect(c.index(card(0))).toBe(2);
  });
  it("gives the card back to the timeline when it moves on or the card changes", () => {
    const c = createCarousel();
    c.step(card(0), 1); expect(c.index(card(1))).toBe(1); // the timeline's own step wins
    c.step(card(1), 1); expect(c.index(card(1, ["x", "y", "z"]))).toBe(1);
    c.step(card(0), 1); c.reset(); expect(c.index(card(0))).toBe(0);
  });
  it("does nothing on a single photo", () => { const c = createCarousel(); c.step(card(0, ["a"]), 1); expect(c.index(card(0, ["a"]))).toBe(0); });
});
