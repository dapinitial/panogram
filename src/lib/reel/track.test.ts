import { describe, expect, it } from "vitest";
import { rampRoute } from "./fixtures";
import { buildTrack, crossings, gainShareAtHalf, headingAt, nearestOnTrack, pointAt, slopeDegAt, steepest } from "./track";

describe("track maths", () => {
  const t = buildTrack(rampRoute(), "to-high-point")!;
  it("measures the ramp", () => { expect(t.totalM).toBeGreaterThan(9950); expect(t.totalM).toBeLessThan(10050); expect(t.startEleM).toBe(3000); expect(t.topEleM).toBe(5000); });
  it("interpolates a point", () => expect(pointAt(t, t.totalM / 2).eleM).toBeCloseTo(4000, 0));
  it("clamps outside the route", () => { expect(pointAt(t, -5).eleM).toBe(3000); expect(pointAt(t, 1e9).eleM).toBe(5000); });
  it("reads the slope as an angle", () => expect(slopeDegAt(t, 5000)).toBeCloseTo(11.3, 0));
  it("finds the 500 m lines", () => expect(crossings(t).map((c) => c.eleM)).toEqual([3500, 4000, 4500]));
  it("puts a crossing where it is", () => expect(crossings(t)[1].p).toBeCloseTo(0.5, 2));
  it("knows half the distance is half this climb", () => expect(gainShareAtHalf(t)).toBeCloseTo(0.5, 2));
  it("finds the steepest stretch of an even ramp", () => expect(steepest(t).grade).toBeCloseTo(0.2, 2));
  it("projects a nearby point onto the route", () => { const r = nearestOnTrack(t, pointAt(t, 2500).lat, -97.0005); expect(r.p).toBeCloseTo(0.25, 2); expect(r.distM).toBeGreaterThan(40); expect(r.distM).toBeLessThan(70); });
  it("cuts at the high point", () => { const upDown = [[...rampRoute()[0], ...rampRoute()[0].slice().reverse()]]; expect(buildTrack(upDown, "to-high-point")!.totalM).toBeLessThan(10050); expect(buildTrack(upDown, "full")!.totalM).toBeGreaterThan(19900); });
  it("joins segments in order", () => { const r = rampRoute()[0]; expect(buildTrack([r.slice(0, 50), r.slice(50)], "full")!.topEleM).toBe(5000); });
  it("heads north on a northbound ramp, at any progress", () => { for (const p of [0, 0.5, 1]) expect(headingAt(t, p)).toBeCloseTo(0, 0); });
  it("refuses a route with no elevation", () => expect(buildTrack([rampRoute()[0].map((p) => ({ ...p, ele: null }))], "full")).toBeNull());
  it("refuses a flat route", () => expect(buildTrack(rampRoute({ startEle: 100, topEle: 100 }), "full")).toBeNull());
  it("refuses a single point", () => expect(buildTrack([[rampRoute()[0][0]]], "full")).toBeNull());
  it("fills a missing elevation from the point before", () => { const r = rampRoute()[0].map((p, i) => (i === 10 ? { ...p, ele: null } : p)); expect(buildTrack([r], "full")!.points[10].eleM).toBe(r[9].ele); });
});
