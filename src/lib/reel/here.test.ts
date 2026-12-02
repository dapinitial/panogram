import { describe, expect, it } from "vitest";
import type { TripMarker } from "../db";
import { distanceM } from "../geo";
import { rampRoute } from "./fixtures";
import { hereAt, photosAt } from "./here";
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
  });
});
