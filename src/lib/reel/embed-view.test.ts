import { describe, expect, it } from "vitest";
import { embedView } from "./embed-view";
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
