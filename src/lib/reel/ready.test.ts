import { describe, expect, it } from "vitest";
import { rampRoute } from "./fixtures";
import { reelBlocker, reelReady, routeBlocker, STORY_FIRST } from "./ready";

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

// The one source of the editor's sentences for "why is there no reel": the Studio's Reel view and
// its Share section both show these.
describe("reelBlocker", () => {
  const route = rampRoute();
  it("is null exactly when the reel is ready", () => {
    for (const c of [undefined, {}, { story: "day" as const }, { weather: "snow" as const }, { date: "2026-07-14", startClock: "01:00", summitClock: "07:05" }]) {
      expect(reelBlocker(route, c) === null).toBe(reelReady(route, c));
    }
    expect(reelBlocker(route, { story: "alpine-start" })).toBeNull();
  });
  it("asks for a story when the route can be filmed but none is chosen", () => {
    expect(reelBlocker(route, undefined)).toBe(STORY_FIRST);
    expect(reelBlocker(route, { kicker: "Day 3" })).toBe("Choose a story in Reel view first.");
  });
  it("names the route's problem first, whatever the settings", () => {
    const flat = route.map((seg) => seg.map((p) => ({ ...p, ele: null })));
    expect(reelBlocker(flat, { story: "day" })).toMatch(/no elevation/);
    expect(reelBlocker(flat, undefined)).toMatch(/no elevation/);
    expect(reelBlocker([], { story: "day" })).toMatch(/only one point/);
    expect(reelBlocker([[route[0][0]]], { story: "day" })).toMatch(/only one point/);
    const down = [route[0].map((p, i) => ({ ...p, ele: 3000 - i }))];
    expect(reelBlocker(down, { story: "day" })).toMatch(/never climbs/);
  });
});

describe("routeBlocker", () => {
  it("is null for a route that climbs, a sentence otherwise", () => {
    expect(routeBlocker(rampRoute(), "to-high-point")).toBeNull();
    expect(routeBlocker([], "to-high-point")).toBe("This route has only one point, so there is nothing to film.");
  });
});
