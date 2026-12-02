import { describe, expect, it } from "vitest";
import { rampRoute } from "./fixtures";
import { reelReady } from "./ready";

describe("reelReady", () => {
  const route = rampRoute();

  it("is false for a trip nobody set up as a reel", () => {
    expect(reelReady(route, undefined)).toBe(false);
    expect(reelReady(route, {})).toBe(false);
    expect(reelReady(route, { weather: "snow", kicker: "Day 3" })).toBe(false);
  });

  it("is true once a story is chosen", () => {
    expect(reelReady(route, { story: "alpine-start" })).toBe(true);
    expect(reelReady(route, { story: "day", span: "full" })).toBe(true);
  });

  it("is true for a real day without a story, as in the Studio", () => {
    expect(reelReady(route, { date: "2026-07-14", startClock: "01:00", summitClock: "07:05" })).toBe(true);
  });

  it("is false for half-entered times without a story", () => {
    expect(reelReady(route, { date: "2026-07-14", startClock: "01:00" })).toBe(false);
    expect(reelReady(route, { startClock: "01:00", summitClock: "07:05" })).toBe(false);
  });

  it("is false for a route that cannot be filmed, whatever the settings", () => {
    const flat = route.map((seg) => seg.map((p) => ({ ...p, ele: null })));
    expect(reelReady(flat, { story: "day" })).toBe(false);
    expect(reelReady([], { story: "day" })).toBe(false);
    expect(reelReady([[route[0][0]]], { story: "day" })).toBe(false);
  });
});
