import { describe, expect, it } from "vitest";
import { rampRoute } from "@/lib/reel/fixtures";
import type { ReelConfig } from "@/lib/reel/types";
import { embedPlaysReel, reelStylePatch, stageFor, stageStopsPlayback, storyLookText, styleSwitchBlocker } from "./reel-style";

const route = rampRoute();
const flat = route.map((seg) => seg.map((p) => ({ ...p, ele: null })));
const trip = (reel?: ReelConfig, r = route) => ({ route: r, fly: reel ? { reel } : {} });

// The Studio's Fly-by view shows what the trip's embed plays: the globe, or the reel's film filling the stage.
describe("stageFor", () => {
  it("is the tall reel in Reel view, whatever the switch says", () => {
    expect(stageFor("reel", trip(), false)).toBe("reel-tall");
    expect(stageFor("reel", trip({ defaultView: "reel", story: "day" }), false)).toBe("reel-tall");
  });

  it("is the globe in Fly-by view with Reel style off", () => {
    expect(stageFor("flyby", trip(), false)).toBe("globe");
    expect(stageFor("flyby", trip({ story: "day", camera: "flyby" }), false)).toBe("globe");
    expect(stageFor("flyby", null, false)).toBe("globe");
  });

  it("is the wide film in Fly-by view with Reel style on and a route the reel can film, story or not (the prompt asks)", () => {
    expect(stageFor("flyby", trip({ defaultView: "reel", story: "day" }), false)).toBe("reel-wide");
    expect(stageFor("flyby", trip({ defaultView: "reel" }), false)).toBe("reel-wide");
  });

  it("is the globe when the route cannot be filmed, or while markers are being placed on the map", () => {
    expect(stageFor("flyby", trip({ defaultView: "reel", story: "day" }, flat), false)).toBe("globe");
    expect(stageFor("flyby", trip({ defaultView: "reel", story: "day" }, []), false)).toBe("globe");
    expect(stageFor("flyby", trip({ defaultView: "reel", story: "day" }), true)).toBe("globe");
  });
});

describe("reelStylePatch", () => {
  it("turns the switch on with the fly-by's camera: still the fly-by, with the reel's look", () => {
    expect(reelStylePatch(true)).toEqual({ defaultView: "reel", camera: "flyby" });
  });
  it("turns only the switch off and leaves the camera as it is", () => {
    expect(reelStylePatch(false)).toEqual({ defaultView: undefined });
  });
});

describe("styleSwitchBlocker", () => {
  it("lets the switch go on without a story (the story prompt asks for one)", () => {
    expect(styleSwitchBlocker(route, undefined)).toBeNull();
    expect(styleSwitchBlocker(route, { units: "metric" })).toBeNull();
  });
  it("keeps it off for a route the reel cannot film, with the reason", () => {
    expect(styleSwitchBlocker(flat, undefined)).toMatch(/no elevation/);
    expect(styleSwitchBlocker([], undefined)).toMatch(/only one point/);
  });
});

// What the trip's embed plays (embedView, as the embed page decides it), which is what Fly-by Look's settings
// change: its reel-only panel follows it. The stage does not: without a story it shows the film under the prompt.
describe("embedPlaysReel", () => {
  it("is the reel when Reel style is on, the route can be filmed and the reel has a story, even while markers are being placed", () => {
    expect(embedPlaysReel(trip({ defaultView: "reel", story: "day" }))).toBe(true);
  });
  it("is the fly-by while the reel has no story (or real day), though the stage shows the film under the prompt", () => {
    expect(embedPlaysReel(trip({ defaultView: "reel" }))).toBe(false);
    expect(embedPlaysReel(trip({ defaultView: "reel", camera: "flyby" }))).toBe(false);
    expect(stageFor("flyby", trip({ defaultView: "reel" }), false)).toBe("reel-wide");
  });
  it("is the fly-by with the switch off, or a route the reel cannot film (the embed falls back to the fly-by)", () => {
    expect(embedPlaysReel(trip())).toBe(false);
    expect(embedPlaysReel(trip({ camera: "flyby", story: "day" }))).toBe(false);
    expect(embedPlaysReel(trip({ defaultView: "reel", story: "day" }, flat))).toBe(false);
    expect(embedPlaysReel(null)).toBe(false);
  });
});

// One rule for Stop: whatever was playing belongs to the stage it played on.
describe("stageStopsPlayback", () => {
  it("stops playback whenever the stage changes kind", () => {
    const reelOn = trip({ defaultView: "reel", story: "day" });
    // "+ Add marker" while the Fly-by view's reel plays: the stage falls back to the globe.
    expect(stageStopsPlayback(stageFor("flyby", reelOn, false), stageFor("flyby", reelOn, true))).toBe(true);
    // A route the reel cannot film arrives while it plays.
    expect(stageStopsPlayback(stageFor("flyby", reelOn, false), stageFor("flyby", trip({ defaultView: "reel", story: "day" }, flat), false))).toBe(true);
    // Reel style turned on during a flight; and Fly-by view to Reel view.
    expect(stageStopsPlayback("globe", "reel-wide")).toBe(true);
    expect(stageStopsPlayback("reel-wide", "reel-tall")).toBe(true);
  });
  it("does not stop it while the stage stays the same", () => {
    for (const s of ["globe", "reel-tall", "reel-wide"] as const) expect(stageStopsPlayback(s, s)).toBe(false);
  });
});

describe("storyLookText", () => {
  it("sends the editor to Reel view's Look from the Fly-by view, where the date and time fields are", () => {
    expect(storyLookText("flyby")).toBe("or enter the date and times in Reel view's Look");
  });
  it("is unchanged in Reel view", () => {
    expect(storyLookText("reel")).toBe("or enter the date and times in Look");
  });
});
