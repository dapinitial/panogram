import { describe, expect, it } from "vitest";
import type { MapRoutePoint } from "@/lib/db";
import { FLYBY, flybyCamera, flybyHeading, flybyPitch } from "./camera-flyby";
import { rampRoute } from "./fixtures";
import { buildTrack, type Track } from "./track";

// The fly-by's camera (src/lib/fly-tour.ts), ported to the reel as poses that depend on progress alone.
const M = 111320, COS19 = Math.cos((19 * Math.PI) / 180);
/** A route from (19, -97) of legs, each `n` steps of 100 m on a compass bearing, climbing all the way. */
function legs(...ls: [bearing: number, n: number][]): MapRoutePoint[][] {
  let lat = 19, lng = -97, ele = 3000;
  const pts: MapRoutePoint[] = [{ lat, lng, ele }];
  for (const [b, n] of ls) for (let i = 0; i < n; i++) {
    const r = (b * Math.PI) / 180;
    lat += (Math.cos(r) * 100) / M; lng += (Math.sin(r) * 100) / (M * COS19); ele += 20;
    pts.push({ lat, lng, ele });
  }
  return [pts];
}
const trackOf = (route: MapRoutePoint[][]) => buildTrack(route, "to-high-point")!;
const ramp = trackOf(rampRoute());
const ang = (a: number, b: number) => Math.abs(((((b - a) % 360) + 540) % 360) - 180);
/** The largest change of the unwrapped heading between neighbouring samples 1/2000 of the route apart. */
function maxStep(track: Track) {
  const h = flybyHeading(track);
  let worst = 0;
  for (let i = 1; i <= 2000; i++) worst = Math.max(worst, Math.abs(h(i / 2000) - h((i - 1) / 2000)));
  return worst;
}

describe("flybyHeading", () => {
  it("is the direction of travel on a straight route", () => {
    const h = flybyHeading(ramp);
    for (const p of [0, 0.1, 0.5, 0.9, 1]) expect(ang(h(p), 0)).toBeLessThan(0.01);
  });

  it("follows each leg of a zigzag, and banks through the bends without a jump", () => {
    const zig = trackOf(legs([45, 15], [315, 15], [45, 15], [315, 15]));
    const h = flybyHeading(zig);
    expect(ang(h(0.125), 45)).toBeLessThan(1); // the middle of each leg, far from both bends
    expect(ang(h(0.375), 315)).toBeLessThan(1);
    expect(ang(h(0.625), 45)).toBeLessThan(1);
    expect(maxStep(zig)).toBeLessThan(1.5);
  });

  it("turns through a hairpin switchback continuously, the short way round", () => {
    const hairpin = trackOf(legs([0, 30], [90, 2], [180, 30]));
    const h = flybyHeading(hairpin);
    expect(maxStep(hairpin)).toBeLessThan(5);
    expect(ang(h(0.1), 0)).toBeLessThan(1);
    expect(ang(h(0.9), 180)).toBeLessThan(1);
    // The turn goes through the east, as the route does: +180°, never -180° through the west.
    expect(h(0.9) - h(0.1)).toBeCloseTo(180, 0);
  });

  it("crosses the ±180° seam without spinning the long way round", () => {
    const seam = trackOf(legs([170, 30], [190, 30]));
    const h = flybyHeading(seam);
    expect(maxStep(seam)).toBeLessThan(1);
    expect(h(1) - h(0)).toBeCloseTo(20, 0);
    expect(ang(h(0), 170)).toBeLessThan(1);
  });

  it("is continuous in p between its samples", () => {
    const zig = trackOf(legs([45, 15], [315, 15]));
    const h = flybyHeading(zig);
    for (let p = 0; p < 1; p += 0.0137) expect(Math.abs(h(p + 1e-6) - h(p))).toBeLessThan(0.01);
  });

  it("gives a number for a two-point track, repeated points, and any p", () => {
    const two = trackOf([[{ lat: 19, lng: -97, ele: 3000 }, { lat: 19.01, lng: -97.01, ele: 3500 }]]);
    const repeated = trackOf([[{ lat: 19, lng: -97, ele: 3000 }, { lat: 19, lng: -97, ele: 3000 }, { lat: 19.01, lng: -97, ele: 3400 }, { lat: 19.01, lng: -97, ele: 3500 }, { lat: 19.01, lng: -97, ele: 3500 }]]);
    for (const t of [two, repeated, ramp]) for (const p of [0, 1, 0.5, -1, 2, NaN]) expect(Number.isFinite(flybyHeading(t)(p))).toBe(true);
    expect(ang(flybyHeading(two)(0.5), flybyHeading(two)(0))).toBeLessThan(0.01);
    expect(ang(flybyHeading(repeated)(0.5), 0)).toBeLessThan(0.01); // due north
  });
});

describe("flybyPitch", () => {
  it("is the fly-by's default without a setting, and its clamp with one", () => {
    expect(flybyPitch(undefined)).toBe(62);
    expect(flybyPitch(45)).toBe(45);
    expect(flybyPitch(30)).toBe(40);
    expect(flybyPitch(90)).toBe(78);
    expect(flybyPitch(NaN)).toBe(62);
  });
});

describe("flybyCamera", () => {
  it("frames the head as the fly-by does: in the middle of the frame, with no padding, climbing and circling", () => {
    const cam = flybyCamera(ramp, undefined);
    for (const c of [cam.climb(0), cam.climb(0.5), cam.climb(1), cam.summit(0), cam.summit(0.5), cam.summit(1)]) {
      expect(c.padTop).toBe(0);
      expect(c.padLeft).toBe(0);
    }
  });

  it("rides over the head along the direction of travel, at the trip's angle with the gentle bob", () => {
    const cam = flybyCamera(ramp, 50);
    for (const p of [0, 0.25, 0.5, 1]) {
      const c = cam.climb(p);
      expect(ang(c.bearing, 0)).toBeLessThan(0.01);
      expect(c.lat).toBeCloseTo(19 + (p * 10000) / M, 6);
      expect(c.pitch).toBeCloseTo(50, 6); // sin(p·4π) is 0 at these p
      expect(c.zoom).toBeCloseTo(FLYBY.runZoom, 6);
    }
    expect(cam.climb(1 / 8).pitch).toBeCloseTo(51.4, 6);
    expect(cam.climb(1 / 8).zoom).toBeCloseTo(FLYBY.runZoom + 0.08, 6);
    expect(cam.climb(3 / 8).pitch).toBeCloseTo(48.6, 6);
    expect(flybyCamera(ramp, undefined).climb(0.5).pitch).toBeCloseTo(62, 6);
    expect(flybyCamera(ramp, 10).climb(0.5).pitch).toBeCloseTo(40, 6);
  });

  it("follows the direction of travel on each leg", () => {
    const zig = trackOf(legs([45, 15], [315, 15]));
    expect(ang(flybyCamera(zig).climb(0.25).bearing, 45)).toBeLessThan(1);
    expect(ang(flybyCamera(zig).climb(0.75).bearing, 315)).toBeLessThan(1);
  });

  it("starts the summit exactly where the climb ended, circles once, and ends pulled back", () => {
    const zig = trackOf(legs([45, 15], [315, 15]));
    const cam = flybyCamera(zig, 55);
    const end = cam.climb(1), start = cam.summit(0), last = cam.summit(1);
    expect(start).toEqual(end);
    expect(last.bearing - end.bearing).toBeCloseTo(360, 9);
    expect(last.pitch).toBeCloseTo(FLYBY.summitPitch - FLYBY.orbitPitchDrop, 9);
    expect(last.zoom).toBeCloseTo(FLYBY.runZoom + FLYBY.summitZoomIn - FLYBY.orbitZoomOut, 9);
    expect([last.lng, last.lat]).toEqual([end.lng, end.lat]);
    // The bearing only ever turns one way, and the pull-back never comes back in.
    let prev = cam.summit(0);
    for (let u = 0.01; u <= 1.0001; u += 0.01) {
      const c = cam.summit(Math.min(1, u));
      expect(c.bearing).toBeGreaterThanOrEqual(prev.bearing - 1e-9);
      if (u > FLYBY.settleS / FLYBY.summitS) expect(c.zoom!).toBeLessThanOrEqual(prev.zoom! + 1e-9);
      prev = c;
    }
  });

  it("settles over the given share before the orbit starts", () => {
    const cam = flybyCamera(ramp, 70);
    const settled = cam.summit(0.25, 0.25);
    expect(settled.bearing).toBeCloseTo(cam.climb(1).bearing, 9);
    expect(settled.pitch).toBeCloseTo(FLYBY.summitPitch, 9);
    expect(settled.zoom).toBeCloseTo(FLYBY.runZoom + FLYBY.summitZoomIn, 9);
    expect(cam.summit(1, 0.25).bearing - cam.climb(1).bearing).toBeCloseTo(360, 9);
  });

  it("gives only finite numbers for a two-point track, repeated points, p = 0 and p = 1", () => {
    const numbers = (v: object) => Object.values(v).filter((x) => typeof x === "number") as number[];
    const two = trackOf([[{ lat: 19, lng: -97, ele: 3000 }, { lat: 19.01, lng: -97.01, ele: 3500 }]]);
    const repeated = trackOf([[{ lat: 19, lng: -97, ele: 3000 }, { lat: 19, lng: -97, ele: 3000 }, { lat: 19.01, lng: -97, ele: 3500 }]]);
    for (const t of [two, repeated, ramp]) {
      const cam = flybyCamera(t);
      for (const c of [cam.climb(0), cam.climb(1), cam.summit(0), cam.summit(1), cam.climb(NaN), cam.summit(NaN)]) {
        for (const n of numbers(c)) expect(Number.isFinite(n)).toBe(true);
      }
    }
  });
});
