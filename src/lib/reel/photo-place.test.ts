import { describe, expect, it } from "vitest";
import type { TripMarker } from "@/lib/db";
import { rampRoute } from "./fixtures";
import { placePhotos, placementTrack, type GeoPhoto } from "./photo-place";
import { buildTrack, nearestOnTrack, pointAt } from "./track";

const t = buildTrack(rampRoute(), "to-high-point")!;
const on = (p: number, url: string, offLng = 0): GeoPhoto => { const q = pointAt(t, p * t.totalM); return { url, lat: q.lat, lng: q.lng + offLng }; };

describe("placePhotos", () => {
  it("creates a marker on the route for a photo", () => { const r = placePhotos(t, [], [on(0.4, "a")]); expect(r.unplaced).toEqual([]); expect(r.markers).toHaveLength(1); expect(r.markers[0]).toMatchObject({ label: "Photo", poiType: "other", photos: ["a"] }); expect(nearestOnTrack(t, r.markers[0].lat, r.markers[0].lng).p).toBeCloseTo(0.4, 2); });
  it("joins a marker within 100 m", () => { const q = pointAt(t, 0.4 * t.totalM); const r = placePhotos(t, [{ lat: q.lat, lng: q.lng, label: "Hut", poiType: "camp" }], [on(0.405, "a")]); expect(r.markers).toHaveLength(1); expect(r.markers[0].photos).toEqual(["a"]); });
  it("groups photos taken together", () => expect(placePhotos(t, [], [on(0.4, "a"), on(0.4, "b"), on(0.401, "c")]).markers).toHaveLength(1));
  it("does not mutate its input", () => { const m: TripMarker[] = [{ lat: pointAt(t, 4000).lat, lng: -97, label: "Hut", poiType: "camp" }]; placePhotos(t, m, [on(0.4, "a")]); expect(m[0].photos).toBeUndefined(); });
  // Review Focus 2
  it("leaves a photo with no position unplaced", () => expect(placePhotos(t, [], [{ url: "a" }])).toEqual({ markers: [], unplaced: ["a"] }));
  it("leaves a photo far from the route unplaced", () => expect(placePhotos(t, [], [on(0.4, "a", 0.05)]).unplaced).toEqual(["a"]));
  it("never puts more than eight on a marker", () => { const r = placePhotos(t, [], Array.from({ length: 11 }, (_, i) => on(0.4, `p${i}`))); expect(r.markers[0].photos).toHaveLength(8); expect(r.unplaced).toEqual(["p8", "p9", "p10"]); });
  it("ignores a half position", () => expect(placePhotos(t, [], [{ url: "a", lat: 19.02 }]).unplaced).toEqual(["a"]));

  // Task 11 rulings: placement never moves, renames or retypes a marker, and never makes a safety-critical one.
  it("keeps an existing marker's place, name and type when a photo joins it", () => {
    const q = pointAt(t, 0.4 * t.totalM);
    const hut: TripMarker = { lat: q.lat + 0.0002, lng: q.lng, label: "Rap station", poiType: "rappel" };
    const r = placePhotos(t, [hut], [on(0.4, "a")]);
    expect(r.markers[0]).toEqual({ ...hut, photos: ["a"] });
  });
  it("adds to the photos a marker already has", () => {
    const q = pointAt(t, 0.4 * t.totalM);
    expect(placePhotos(t, [{ lat: q.lat, lng: q.lng, label: "Hut", poiType: "camp", photos: ["x"] }], [on(0.4, "a")]).markers[0].photos).toEqual(["x", "a"]);
  });
});

describe("placementTrack", () => {
  it("measures a route with no elevation, which the reel cannot film", () => {
    const flat = rampRoute().map((seg) => seg.map((p) => ({ ...p, ele: null })));
    const tr = placementTrack(flat)!;
    expect(tr.totalM).toBeCloseTo(10000, -1);
    expect(placePhotos(tr, [], [on(0.4, "a")]).markers).toHaveLength(1);
  });
  it("has no track for a single point", () => expect(placementTrack([[{ lat: 19, lng: -97, ele: 3000 }]])).toBeNull());
});
