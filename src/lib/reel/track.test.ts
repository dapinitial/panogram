import { describe, expect, it } from "vitest";
import { rampRoute } from "./fixtures";
import type { MapRoutePoint } from "../db";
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

  // Legs of 100 m steps, each heading (dLat, dLng) in metres per step, climbing evenly 0 -> 1000 m.
  const bent = (legs: [number, number][], stepsPerLeg = 50): MapRoutePoint[][] => {
    const pts: MapRoutePoint[] = [{ lat: 19, lng: -97, ele: 0 }];
    const n = legs.length * stepsPerLeg;
    for (const [dy, dx] of legs) for (let s = 0; s < stepsPerLeg; s++) {
      const q = pts[pts.length - 1];
      pts.push({ lat: q.lat + dy / 111320, lng: q.lng + dx / (111320 * Math.cos((19 * Math.PI) / 180)), ele: (pts.length * 1000) / n });
    }
    return [pts];
  };
  const sweep = (tr: NonNullable<ReturnType<typeof buildTrack>>) => Array.from({ length: 101 }, (_, i) => headingAt(tr, i / 100));
  const maxStep = (h: number[]) => Math.max(...h.slice(1).map((v, i) => Math.abs(v - h[i])));

  it("turns from facing the summit to facing the trail near the top (north then east)", () => {
    const tr = buildTrack(bent([[100, 0], [0, 100]]), "full")!;
    const h = sweep(tr);
    expect(h[0]).toBeGreaterThan(35); // at the start the summit is north-east (about 45) while the trail heads north
    expect(h[0]).toBeLessThan(55);
    expect(h[25]).toBeGreaterThan(55); // a quarter in, it still faces the summit, not the trail
    expect(h[25]).toBeLessThan(75);
    expect(h[100]).toBeGreaterThan(80); // final stretch heads east
    expect(h[100]).toBeLessThan(100);
    expect(h[100]).toBeGreaterThan(h[25] + 15);
    expect(maxStep(h)).toBeLessThan(10);
  });
  it("does not spin the long way round (west then north)", () => {
    const h = sweep(buildTrack(bent([[0, -100], [100, 0]]), "full")!);
    expect(maxStep(h)).toBeLessThan(10);
    expect(Math.abs(h[100] - h[0])).toBeLessThan(180);
    expect(Math.abs(h[100] - h[0]) % 360).toBeGreaterThan(20); // it does turn
  });
  it("keeps one continuous heading across the 0/360 line (north-west then north-east)", () => {
    const h = sweep(buildTrack(bent([[100, -100], [100, 100]]), "full")!);
    expect(maxStep(h)).toBeLessThan(10);
    expect(Math.abs(h[100] - h[0])).toBeLessThan(180);
  });

  it("refuses a route under a metre long", () => {
    const p = rampRoute({ points: 2, stepM: 0.1 });
    expect(buildTrack(p, "full")).toBeNull();
  });
  it("returns the true last point when the end repeats", () => {
    const r = rampRoute()[0];
    const tail = { ...r[r.length - 1] };
    const tr = buildTrack([[...r, tail, tail]], "full")!;
    const want = { lat: tail.lat, lng: tail.lng, eleM: 5000 };
    expect(pointAt(tr, tr.totalM)).toEqual(want);
    expect(pointAt(tr, 1e9)).toEqual(want);
  });
  it("measures a track shorter than the window whole", () => {
    const short = buildTrack(rampRoute({ points: 3, stepM: 100, startEle: 0, topEle: 40 }), "full")!;
    expect(steepest(short).grade).toBeCloseTo(40 / short.totalM, 3);
  });
});
