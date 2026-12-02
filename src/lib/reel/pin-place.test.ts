import { describe, expect, it } from "vitest";
import { placePin, PIN_EDGE_PAD, PIN_GAP } from "./pin-place";

const W = 400, DOT = 10, REACH = DOT / 2 + PIN_GAP;

describe("placePin", () => {
  it("keeps the usual side when the text fits there", () => {
    expect(placePin({ x: 100, frameW: W, textW: 120, dotW: DOT, prefer: "right" })).toEqual({ side: "right", maxW: W - PIN_EDGE_PAD - 100 - REACH });
    expect(placePin({ x: 300, frameW: W, textW: 120, dotW: DOT, prefer: "left" }).side).toBe("left");
  });
  it("moves a label that would cross the right edge to the left of its dot", () => {
    const r = placePin({ x: 360, frameW: W, textW: 180, dotW: DOT, prefer: "right" });
    expect(r.side).toBe("left");
    expect(r.maxW).toBe(360 - REACH - PIN_EDGE_PAD);
  });
  it("moves a label that would cross the left edge to the right of its dot", () => {
    expect(placePin({ x: 30, frameW: W, textW: 150, dotW: DOT, prefer: "left" }).side).toBe("right");
  });
  it("shortens a label too long for either side, on the roomier side", () => {
    const r = placePin({ x: 150, frameW: W, textW: 900, dotW: DOT, prefer: "right" });
    expect(r).toEqual({ side: "right", maxW: W - PIN_EDGE_PAD - 150 - REACH });
    expect(placePin({ x: 260, frameW: W, textW: 900, dotW: DOT, prefer: "right" }).side).toBe("left");
  });
  it("never gives a negative width, even for a dot past the edge", () => {
    expect(placePin({ x: W + 50, frameW: W, textW: 80, dotW: DOT, prefer: "right" })).toMatchObject({ side: "left" });
    expect(placePin({ x: -50, frameW: W, textW: 80, dotW: DOT, prefer: "left" }).maxW).toBeGreaterThanOrEqual(0);
  });
});
