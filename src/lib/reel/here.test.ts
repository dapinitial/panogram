import { describe, expect, it } from "vitest";
import type { TripMarker } from "../db";
import { distanceM } from "../geo";
import { rampRoute } from "./fixtures";
import { hereAt, hereOnRoute, photosAt } from "./here";
import { placePhotos, placementTracks } from "./photo-place";
import { buildTimeline } from "./timeline";
import { buildTrack, nearestOnTrack, pointAt } from "./track";
import { MAX_PHOTOS_PER_MARKER } from "./types";

const route = rampRoute();
const track = buildTrack(route, "to-high-point")!;
const tl = buildTimeline({ track, markers: [], config: { story: "day", opening: "region" } });
const at = (label: string) => tl.phases.find((p) => p.label === label)!.t;
const place = (markers: TripMarker[], urls: string[], t: number) => placePhotos(placementTracks(route), markers, photosAt(urls, hereAt(tl, t)));

describe("the place on the route the playhead is at", () => {
  it("is where the film's head is during the climb", () => {
    const t = at("Climb") + 10, f = tl.frame(t);
    expect(hereAt(tl, t)).toEqual({ lat: f.head.lat, lng: f.head.lng });
    expect(nearestOnTrack(track, f.head.lat, f.head.lng).distM).toBeLessThan(0.5);
  });

  it("is the start of the filmed span during the opening, the title and the descent", () => {
    const start = { lat: track.points[0].lat, lng: track.points[0].lng };
    for (const t of [0, at("Title") + 1, at("Climb") - 0.5]) expect(hereAt(tl, t)).toEqual(start);
  });

  it("is the top of the filmed span at the summit and in the ending", () => {
    const top = pointAt(track, track.totalM);
    for (const t of [at("Summit") + 1, tl.totalS - 1, tl.totalS]) expect(hereAt(tl, t)).toEqual({ lat: top.lat, lng: top.lng });
  });

  it("takes any number, as frame does: one that is not finite is the start", () => {
    expect(hereAt(tl, Number.NaN)).toEqual({ lat: track.points[0].lat, lng: track.points[0].lng });
  });
});

describe("here, on a route with a gap between its segments", () => {
  // Due north 5 km, then a 3 km gap east (a drive), then due north 5 km more: the filmed line crosses
  // the gap straight, 1.5 km from either segment at its middle.
  const northM = (lat0: number, lng: number, n: number, e0: number, e1: number) =>
    Array.from({ length: n }, (_, i) => ({ lat: lat0 + (i * 100) / 111320, lng, ele: e0 + ((e1 - e0) * i) / (n - 1) }));
  const a = northM(19, -97, 51, 3000, 4000);
  const eastLng = -97 + 3000 / (111320 * Math.cos((19.045 * Math.PI) / 180));
  const b = northM(a[50].lat, eastLng, 51, 4000, 5000);
  const gapRoute = [a, b];
  const gapTl = buildTimeline({ track: buildTrack(gapRoute, "to-high-point")!, markers: [], config: { story: "day", opening: "region" } });
  const climb = gapTl.phases.find((p) => p.label === "Climb")!.t, summit = gapTl.phases.find((p) => p.label === "Summit")!.t;
  const samples = Array.from({ length: 80 }, (_, i) => climb + ((summit - climb) * i) / 79);

  it("the filmed head does cross the gap, off any segment (why snapping is needed)", () => {
    const tracks = placementTracks(gapRoute);
    const off = samples.filter((t) => { const h = hereAt(gapTl, t); return Math.min(...tracks.map((tr) => nearestOnTrack(tr, h.lat, h.lng).distM)) > 150; });
    expect(off.length).toBeGreaterThan(0);
  });

  it("is always a point on a real segment, so a photo placed here never goes to Unplaced for being off the route", () => {
    const tracks = placementTracks(gapRoute);
    for (const t of samples) {
      const h = hereOnRoute(gapTl, t, gapRoute);
      expect(Math.min(...tracks.map((tr) => nearestOnTrack(tr, h.lat, h.lng).distM))).toBeLessThan(0.5);
      expect(placePhotos(tracks, [], photosAt(["x"], h)).unplaced).toEqual([]);
    }
  });

  it("is the head itself wherever the head is on the route", () => {
    const t = climb + 2, h = hereAt(gapTl, t), s = hereOnRoute(gapTl, t, gapRoute);
    expect(distanceM(h.lat, h.lng, s.lat, s.lng)).toBeLessThan(0.5);
  });

  it("is the head as it is when there is no route to snap to", () => {
    expect(hereOnRoute(tl, at("Climb") + 10, [])).toEqual(hereAt(tl, at("Climb") + 10));
  });
});

describe("photos added here", () => {
  it("go to that place whatever their own GPS says", () => {
    expect(photosAt(["a", "b"], { lat: 1, lng: 2 })).toEqual([{ url: "a", lat: 1, lng: 2 }, { url: "b", lat: 1, lng: 2 }]);
  });

  it("make one new automatic photo marker exactly there", () => {
    const t = at("Climb") + 12, here = hereAt(tl, t);
    const r = place([], ["a", "b", "c"], t);
    expect(r.unplaced).toEqual([]);
    expect(r.markers).toHaveLength(1);
    expect(r.markers[0]).toMatchObject({ label: "Photo", poiType: "other", photos: ["a", "b", "c"] });
    expect(distanceM(r.markers[0].lat, r.markers[0].lng, here.lat, here.lng)).toBeLessThan(0.5);
  });

  it("join a marker within the join distance, which keeps its place, name and type", () => {
    const t = at("Climb") + 12, here = hereAt(tl, t);
    const rap: TripMarker = { lat: here.lat + 60 / 111320, lng: here.lng, label: "Rap station", poiType: "rappel" };
    const r = place([rap], ["a"], t);
    expect(r.markers).toEqual([{ ...rap, photos: ["a"] }]);
  });

  it("send what a marker cannot hold to Unplaced", () => {
    const urls = Array.from({ length: MAX_PHOTOS_PER_MARKER + 2 }, (_, i) => `p${i}`);
    const r = place([], urls, at("Climb") + 12);
    expect(r.markers[0].photos).toHaveLength(MAX_PHOTOS_PER_MARKER);
    expect(r.unplaced).toEqual(["p8", "p9"]);
    expect(r.full).toEqual(["p8", "p9"]);
  });

  it("say which went to Unplaced because a marker was full, and only those", () => {
    const r = placePhotos(placementTracks(route), [], [{ url: "none" }, { url: "far", lat: 25, lng: -97 }]);
    expect(r.unplaced).toEqual(["none", "far"]);
    expect(r.full).toEqual([]);
  });
});
