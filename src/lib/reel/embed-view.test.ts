import { describe, expect, it } from "vitest";
import { EMBED_CHANGE_TEXT, embedChange, embedView } from "./embed-view";
import { rampRoute } from "./fixtures";
import type { ReelConfig } from "./types";

const route = rampRoute();
const trip = (reel?: ReelConfig, r = route) => ({ route: r, fly: reel ? { reel } : {} });
const ready: ReelConfig = { story: "alpine-start" };
const flat = route.map((seg) => seg.map((p) => ({ ...p, ele: null })));

describe("embedView", () => {
  it("plays the fly-by when asked, always", () => {
    expect(embedView(trip({ ...ready, defaultView: "reel" }), "flyby")).toBe("flyby");
    expect(embedView(trip(ready), "flyby")).toBe("flyby");
  });

  it("plays the reel when asked and the trip can play one", () => {
    expect(embedView(trip(ready), "reel")).toBe("reel");
    expect(embedView(trip({ ...ready, defaultView: "reel" }), "reel")).toBe("reel");
  });

  it("falls back to the fly-by when asked for a reel the trip cannot play", () => {
    expect(embedView(trip(), "reel")).toBe("flyby");
    expect(embedView(trip({ weather: "snow" }), "reel")).toBe("flyby");
    expect(embedView(trip(ready, flat), "reel")).toBe("flyby");
    expect(embedView(trip(ready, []), "reel")).toBe("flyby");
  });

  it("with no parameter, plays the reel only when the switch is on and the reel is ready", () => {
    expect(embedView(trip({ ...ready, defaultView: "reel" }), undefined)).toBe("reel");
    expect(embedView(trip(ready), undefined)).toBe("flyby");
    expect(embedView(trip(), undefined)).toBe("flyby");
    // The switch on, but the story since removed or the route unusable: the fly-by, never an empty frame.
    expect(embedView(trip({ defaultView: "reel" }), undefined)).toBe("flyby");
    expect(embedView(trip({ ...ready, defaultView: "reel" }, flat), undefined)).toBe("flyby");
  });

  it("treats any other value as no parameter", () => {
    for (const v of ["", "REEL", "Flyby", "tall", "reel ", "1"]) {
      expect(embedView(trip({ ...ready, defaultView: "reel" }), v)).toBe("reel");
      expect(embedView(trip(ready), v)).toBe("flyby");
    }
  });
});

// What a save would change on a live client page: the film the embed plays (no ?view, which only a
// page that asks for it carries) for the saved trip against the draft. Any edit counts, wherever made.
describe("embedChange", () => {
  const live = (reel?: ReelConfig, r = route, published = true) => ({ route: r, fly: reel ? { reel } : {}, published });
  const on: ReelConfig = { ...ready, defaultView: "reel" };

  it("says nothing when the film does not change", () => {
    expect(embedChange(live(on), live(on))).toBeNull();
    expect(embedChange(live(ready), live({ ...ready, units: "metric" }))).toBeNull();
    expect(embedChange(live(), live())).toBeNull();
    // The switch on, but the reel not ready before or after: the fly-by both times.
    expect(embedChange(live({ defaultView: "reel" }), live({ defaultView: "reel", kicker: "Day 3" }))).toBeNull();
  });

  it("warns when the switch is turned on or off", () => {
    expect(embedChange(live(ready), live(on))).toBe("reel");
    expect(embedChange(live(on), live(ready))).toBe("flyby");
  });

  it("warns when the reel stops being ready with the switch on (story or day cleared, flat route)", () => {
    expect(embedChange(live(on), live({ defaultView: "reel" }))).toBe("flyby");
    expect(embedChange(live(on), live(on, flat))).toBe("flyby");
  });

  it("warns when a reel becomes ready again with the switch still on", () => {
    expect(embedChange(live({ defaultView: "reel" }), live(on))).toBe("reel");
    expect(embedChange(live(on, flat), live(on))).toBe("reel");
  });

  it("says nothing for a trip that is not live before and after the save", () => {
    expect(embedChange(live(ready, route, false), live(on))).toBeNull();
    expect(embedChange(live(ready), live(on, route, false))).toBeNull();
    expect(embedChange(undefined, live(on))).toBeNull(); // a new trip has no saved page
  });

  // The camera is part of what a client's page shows: a live reel embed that changes camera warns too.
  it("warns when both play the reel but the camera changes", () => {
    const fly: ReelConfig = { ...on, camera: "flyby" };
    expect(embedChange(live(on), live(fly))).toBe("camera");
    expect(embedChange(live(fly), live(on))).toBe("camera");
    expect(embedChange(live(fly), live({ ...fly, units: "metric" }))).toBeNull();
    // The embed plays the fly-by before or after: the film's own warning, or nothing, never the camera's.
    expect(embedChange(live(ready), live({ ...ready, camera: "flyby" }))).toBeNull();
    expect(embedChange(live(ready), live(fly))).toBe("reel");
    expect(embedChange(live(fly), live({ ...ready, camera: "flyby" }))).toBe("flyby");
    expect(embedChange(live(on, route, false), live(fly))).toBeNull();
  });

  it("has one sentence for each direction", () => {
    expect(EMBED_CHANGE_TEXT.reel).toBe("Pages that embed this trip will switch to the reel when you save.");
    expect(EMBED_CHANGE_TEXT.flyby).toBe("Pages that embed this trip will switch back to the fly-by when you save.");
    expect(EMBED_CHANGE_TEXT.camera).toBe("Pages that embed this trip will show the new camera when you save.");
  });
});
