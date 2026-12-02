import { describe, expect, it } from "vitest";
import { rampRoute } from "@/lib/reel/fixtures";
import type { ReelConfig } from "@/lib/reel/types";
import { reelStylePatch, stageFor, styleSwitchBlocker } from "./reel-style";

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
