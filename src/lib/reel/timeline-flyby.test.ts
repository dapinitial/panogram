import { describe, expect, it } from "vitest";
import type { MapRoutePoint, TripMarker } from "@/lib/db";
import { FLYBY, flybyCamera } from "./camera-flyby";
import { rampRoute } from "./fixtures";
import { buildTimeline } from "./timeline";
import { buildTrack, pointAt, type Track } from "./track";
import type { ReelConfig, ReelFrame, Timeline } from "./types";

// The reel with the fly-by's camera (config.camera "flyby"), and proof that a trip without it
// plays exactly the reel it played before.
const M = 111320, COS19 = Math.cos((19 * Math.PI) / 180);
/** A zigzag up a slope: six 1 km legs alternating north-east and north-west. */
function zigzag(): MapRoutePoint[][] {
  const pts: MapRoutePoint[] = []; let lat = 19, lng = -97;
  for (let i = 0; i <= 60; i++) {
    pts.push({ lat, lng, ele: 3000 + i * 30 });
    const leg = Math.floor(i / 10) % 2 ? -1 : 1;
    lat += 100 / M; lng += (leg * 100) / (M * COS19);
  }
  return [pts];
}
const ramp = buildTrack(rampRoute(), "to-high-point")!;
const zig = buildTrack(zigzag(), "to-high-point")!;
const mk = (track: Track, p: number, photos: string[], extra: Partial<TripMarker> = {}): TripMarker => { const q = pointAt(track, p * track.totalM); return { lat: q.lat, lng: q.lng, label: "M", poiType: "other", photos, ...extra }; };
const build = (track: Track, config: ReelConfig, markers: TripMarker[] = [], flyPitch?: number) => buildTimeline({ track, markers, config, flyPitch });
const phaseStart = (tl: Timeline, label: string) => tl.phases.find((p) => p.label === label)!.t;
const r6 = (c: object) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round((v as number) * 1e6) / 1e6]));

describe("the default camera is unchanged", () => {
  // Captured from the reel before the fly-by camera existed (commit 8e07286), rounded to 6 places.
  it("gives the same camera as before on the ramp, with photos, a caption and the summit moment", () => {
    const markers = [{ ...mk(ramp, 0.3, ["a", "b"]) }, { ...mk(ramp, 0.6, []), label: "R", poiType: "rappel" as const, caption: "Rest" }];
    const tl = build(ramp, { story: "alpine-start" }, markers);
    expect(tl.totalS).toBe(57.6);
    const was: [number, object][] = [
      [0, { lng: -97, lat: 19.049407, bearing: -12, pitch: 71, padTop: 0.46, fitM: 10000, fitShare: 1 }],
      [4, { lng: -97, lat: 19.038428, bearing: -9.333333, pitch: 72.111111, padTop: 0.482222, zoom: 13.7, fitM: 10000, fitShare: 0.777778 }],
      [9, { lng: -97, lat: 19.005088, bearing: 0, pitch: 76.169934, zoom: 13.767973, padTop: 0.56 }],
      [35, { lng: -97, lat: 19.063947, bearing: 0, pitch: 78.13556, zoom: 14.554224, padTop: 0.56 }],
      [55, { lng: -97, lat: 19.064589, bearing: 26.306667, pitch: 74.004444, padTop: 0.497556, zoom: 14.9, fitM: 10000, fitShare: 0.624444 }],
      [57.6, { lng: -97, lat: 19.049407, bearing: -12, pitch: 71, padTop: 0.46, zoom: 14.9, fitM: 10000, fitShare: 1 }],
    ];
    for (const [t, cam] of was) expect(r6(tl.frame(t).camera), `t=${t}`).toEqual(cam);
  });

  it("gives the same camera as before through a zigzag's bends and its summit", () => {
    const tl = build(zig, { story: "day" });
    expect(tl.totalS).toBe(56);
    const was: [number, object][] = [
      [5, { lng: -96.998522, lat: 19.006587, bearing: -4.182323, pitch: 74.888889, padTop: 0.537778, zoom: 13.7, fitM: 6000, fitShare: 0.222222 }],
      [30, { lng: -96.997131, lat: 19.03322, bearing: -7.451365, pitch: 77.849058, zoom: 14.439623, padTop: 0.56 }],
      [40, { lng: -96.993082, lat: 19.047358, bearing: -44.281874, pitch: 78.635953, zoom: 14.754381, padTop: 0.56 }],
      [49, { lng: -97, lat: 19.053899, bearing: 33.759137, pitch: 79, zoom: 14.9, padTop: 0.56 }],
      [53, { lng: -96.996674, lat: 19.041771, bearing: 16.504568, pitch: 75, padTop: 0.51, zoom: 14.9, fitM: 6000, fitShare: 0.5 }],
    ];
    for (const [t, cam] of was) expect(r6(tl.frame(t).camera), `t=${t}`).toEqual(cam);
  });

  it("ignores camera: undefined and the fly-by's pitch when the camera is not chosen", () => {
    const markers = [mk(zig, 0.3, ["a", "b"]), mk(zig, 1, ["s"], { poiType: "summit" })];
    const plain = build(zig, { story: "alpine-start" }, markers);
    const unset = build(zig, { story: "alpine-start", camera: undefined }, markers, 45);
    expect(unset.totalS).toBe(plain.totalS);
    for (let t = 0; t <= plain.totalS; t += 2.5) expect(unset.frame(t), `t=${t}`).toEqual(plain.frame(t));
  });
});

describe("the fly-by camera", () => {
  const fly: ReelConfig = { story: "day", camera: "flyby" };

  it("keeps the opening and title, and flies the climb as the fly-by's poses", () => {
    const close = build(zig, { story: "day" }), tl = build(zig, fly, [], 50);
    expect(tl.frame(1)).toEqual(close.frame(1)); // the title shot is shared
    const cam = flybyCamera(zig, 50), climbAt = phaseStart(tl, "Climb");
    for (const t of [climbAt, climbAt + 10, climbAt + 25, phaseStart(tl, "Summit") - 0.01]) {
      const f = tl.frame(t);
      expect(f.phase).toBe("climb");
      expect(f.camera).toEqual(cam.climb(f.progress));
      expect(Math.abs(f.camera.pitch - 50)).toBeLessThanOrEqual(1.4 + 1e-9);
    }
  });

  it("lands the descent on the fly-by's first pose", () => {
    const tl = build(zig, fly, [], 50), climbAt = phaseStart(tl, "Climb");
    const a = tl.frame(climbAt - 1e-6).camera, b = tl.frame(climbAt).camera;
    expect(Math.abs(a.pitch - b.pitch)).toBeLessThan(1e-3);
    expect(Math.abs(a.bearing - b.bearing)).toBeLessThan(1e-3);
    expect(a.fitShare ?? 0).toBeLessThan(1e-3);
  });

  it("circles the top exactly once from the climb's last bearing, slowly, whatever the summit's length", () => {
    const tops = [[], [mk(zig, 1, ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"], { poiType: "summit" })]];
    for (const markers of tops) {
      const tl = build(zig, fly, markers), at = phaseStart(tl, "Summit"), end = phaseStart(tl, "Ending");
      expect(end - at).toBeGreaterThanOrEqual(FLYBY.summitS); // as slow as the fly-by's own orbit, or slower
      const climbEnd = tl.frame(at - 1e-6).camera, first = tl.frame(at).camera, last = tl.frame(end - 1e-6).camera;
      expect(Math.abs(first.bearing - climbEnd.bearing)).toBeLessThan(1e-3);
      expect(last.bearing - first.bearing).toBeCloseTo(360, 2);
      expect(last.pitch).toBeCloseTo(FLYBY.summitPitch - FLYBY.orbitPitchDrop, 2);
      expect(last.zoom!).toBeCloseTo(FLYBY.runZoom + FLYBY.summitZoomIn - FLYBY.orbitZoomOut, 2);
    }
  });

  it("ends cleanly without the summit moment: no orbit, the outro turns the short way to the title", () => {
    const tl = build(zig, { ...fly, summitMoment: false });
    expect(tl.phases.some((p) => p.label === "Summit")).toBe(false);
    const outro = phaseStart(tl, "Ending"), from = tl.frame(outro - 1e-6).camera;
    const to = tl.frame(outro).camera;
    expect(Math.abs(to.bearing - from.bearing)).toBeLessThan(1e-3);
    expect(Math.abs(to.pitch - from.pitch)).toBeLessThan(1e-3);
    expect(Math.abs(to.zoom! - from.zoom!)).toBeLessThan(1e-3);
    let turned = 0, prev = from.bearing;
    for (let t = outro; t <= tl.totalS; t += 1 / 30) { const b = tl.frame(t).camera.bearing; turned += Math.abs(b - prev); prev = b; }
    expect(turned).toBeLessThanOrEqual(180);
  });

  it("is a pure function of time: frames in order and out of order agree", () => {
    const tl = build(zig, fly, [mk(zig, 0.4, ["a", "b"]), mk(zig, 0.7, [], { caption: "Rest", poiType: "rappel" })], 66);
    const ts = Array.from({ length: 80 }, (_, i) => (i * tl.totalS) / 79);
    const inOrder = ts.map((t) => tl.frame(t));
    const shuffled = ts.map((t, i) => [t, (i * 37) % 80] as const).sort((a, b) => a[1] - b[1]);
    const outOfOrder = new Map<number, ReelFrame>(shuffled.map(([t]) => [t, tl.frame(t)]));
    ts.forEach((t, i) => expect(outOfOrder.get(t)).toEqual(inOrder[i]));
  });

  it("moves smoothly: no jump in 1/30 s anywhere in the film", () => {
    const ang = (a: number, b: number) => Math.abs(((((b - a) % 360) + 540) % 360) - 180);
    for (const tl of [build(zig, fly, [mk(zig, 0.5, ["a", "b", "c"])]), build(zig, { ...fly, summitMoment: false }), build(ramp, { ...fly, opening: "space" }, [], 78)]) {
      for (let i = 0; i < tl.totalS * 30; i++) {
        const a = tl.frame(i / 30).camera, b = tl.frame((i + 1) / 30).camera;
        // The orbit's 360° over 11 s peaks near 2× its mean rate: about 2.2° a frame.
        expect(ang(a.bearing, b.bearing), `bearing at ${i / 30}`).toBeLessThan(3);
        expect(Math.abs(a.pitch - b.pitch), `pitch at ${i / 30}`).toBeLessThan(2);
        expect(Math.abs(a.lat - b.lat) + Math.abs(a.lng - b.lng), `centre at ${i / 30}`).toBeLessThan(0.005);
      }
    }
  });

  it("gives only finite numbers for a two-point track and repeated points", () => {
    const numbers = (v: unknown): number[] => (typeof v === "number" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(numbers) : []);
    const two = buildTrack([[{ lat: 19, lng: -97, ele: 3000 }, { lat: 19.01, lng: -97.01, ele: 3500 }]], "to-high-point")!;
    const rep = buildTrack([[{ lat: 19, lng: -97, ele: 3000 }, { lat: 19, lng: -97, ele: 3000 }, { lat: 19.01, lng: -97, ele: 3500 }, { lat: 19.01, lng: -97, ele: 3500 }]], "to-high-point")!;
    for (const track of [two, rep]) {
      const tl = build(track, fly);
      for (let t = -1; t <= tl.totalS + 1; t += 0.5) for (const n of numbers(tl.frame(t))) expect(Number.isFinite(n), `t=${t}`).toBe(true);
    }
  });
});
