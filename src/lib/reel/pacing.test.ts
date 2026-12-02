import { describe, expect, it } from "vitest";
import { buildPacing, climbCurve } from "./pacing";

describe("pacing", () => {
  it("follows the spike's curve with no holds", () => { const pc = buildPacing(40, []); expect(pc.climbS).toBe(40); expect(pc.progressAt(20)).toBeCloseTo(climbCurve(0.5)); expect(pc.progressAt(40)).toBe(1); expect(pc.timeOf(climbCurve(0.25))).toBeCloseTo(10, 3); });
  it("holds progress still and pushes later times back", () => {
    const pc = buildPacing(40, [{ p: 0.5, s: 2 }]);
    const h = pc.holds[0], at = pc.progressAt(h.startS);
    expect(pc.climbS).toBe(42);
    expect(pc.progressAt(h.startS + 1.9)).toBe(at);
    expect(pc.timeOf(0.8)).toBeCloseTo(buildPacing(40, []).timeOf(0.8) + 2, 5);
  });
  it("chains holds at the same progress", () => { const pc = buildPacing(40, [{ p: 0.3, s: 3 }, { p: 0.3, s: 1 }]); expect(pc.holds[1].startS).toBeCloseTo(pc.holds[0].startS + 3); });
  it("can hold at the very top", () => { const pc = buildPacing(40, [{ p: 1, s: 2 }]); expect(pc.holds[0].startS).toBe(40); expect(pc.progressAt(41)).toBe(1); });
});
