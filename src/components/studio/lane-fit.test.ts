import { describe, expect, it } from "vitest";
import { capsHidden, nameShows, phaseFits } from "./lane-fit";

describe("phaseFits", () => {
  // Title 0-3 s, Climb 3-47, Summit 47-50, Ending 50-56, on a 224 px lane (4 px a second).
  const ts = [0, 3, 47, 50], total = 56, lane = 224;
  it("shows a phase name only where it fits whole before the next one starts", () => {
    expect(phaseFits([30, 30, 30, 30], ts, total, lane)).toEqual([false, true, false, true]);
  });
  it("lets the last name run a little past the lane's end, no further", () => {
    expect(phaseFits([30, 30, 30, 36], ts, total, lane)).toEqual([false, true, false, true]);
    expect(phaseFits([30, 30, 30, 37], ts, total, lane)).toEqual([false, true, false, false]);
  });
});

describe("nameShows", () => {
  // "Regroup here" drawn 72 px wide: 6 px a character.
  it("shows a whole name", () => expect(nameShows(72, 72, 12)).toBe(true));
  it("shows a cut name that keeps at least four characters and its ellipsis", () => {
    expect(nameShows(30, 72, 12)).toBe(true);
    expect(nameShows(29, 72, 12)).toBe(false);
  });
  it("drops a sliver: one or two letters are not shown, the mark is shown alone", () => {
    expect(nameShows(6, 72, 12)).toBe(false);
    expect(nameShows(0, 72, 12)).toBe(false);
  });
  it("shows a name of under four characters only whole", () => {
    expect(nameShows(18, 18, 3)).toBe(true);
    expect(nameShows(17, 18, 3)).toBe(false);
  });
});

describe("capsHidden", () => {
  const u = (left: number, right: number) => ({ left, right, unverified: true });
  const o = (left: number, right: number) => ({ left, right, unverified: false });
  it("hides an ordinary caption that an unverified one would overprint, even by a pixel", () => {
    expect(capsHidden([o(200, 253), u(246, 324), o(302, 335)])).toEqual([true, false, true]);
    expect(capsHidden([o(200, 247), u(246, 324)])).toEqual([true, false]);
  });
  it("never hides an unverified caption, and leaves clear ones alone", () => {
    expect(capsHidden([o(100, 150), u(160, 230), u(240, 300), o(310, 340)])).toEqual([false, false, false, false]);
  });
});

