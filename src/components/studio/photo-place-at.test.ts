import { describe, expect, it } from "vitest";
import type { TripMarker } from "@/lib/db";
import { distanceM } from "@/lib/geo";
import { rampRoute } from "@/lib/reel/fixtures";
import { MAX_PHOTOS_PER_MARKER } from "@/lib/reel/types";
import { photoOnMap, placePhotoAt, timeAtPointer } from "./photo-place-at";
import { blankDraft, type Draft } from "./useStudio";

const route = rampRoute(); // due north from (19, -97), 10 km
const at = (m: number) => ({ lat: 19 + m / 111320, lng: -97 });
const draft = (markers: TripMarker[], tray?: string[], photoLinks?: Record<string, string>): Draft =>
  ({ ...blankDraft(), id: "t", route, markers, fly: tray || photoLinks ? { reel: { ...(tray && { unplacedPhotos: tray }), ...(photoLinks && { photoLinks }) } } : {} });
const hut = (m: number, photos?: string[]): TripMarker => ({ ...at(m), label: "Hut", poiType: "camp", ...(photos && { photos }) });

describe("placing one photo at a place on the route", () => {
  it("moves a tray photo onto a new automatic photo marker exactly there, keeping its link and address", () => {
    const d = draft([], ["blob:a", "b"], { "blob:a": "https://album/1" });
    const r = placePhotoAt(d, { tray: 0 }, at(4000))!;
    expect(r.draft.fly.reel).toEqual({ unplacedPhotos: ["b"], photoLinks: { "blob:a": "https://album/1" } });
    expect(r.draft.markers).toHaveLength(1);
    expect(r.draft.markers[0]).toMatchObject({ label: "Photo", poiType: "other", photos: ["blob:a"] });
    expect(distanceM(r.draft.markers[0].lat, r.draft.markers[0].lng, at(4000).lat, at(4000).lng)).toBeLessThan(0.5);
    expect(r.marker).toBe(0);
  });

  it("joins a marker within the join distance, and its tray empties to no key", () => {
    const r = placePhotoAt(draft([hut(4050)], ["a"]), { tray: 0 }, at(4000))!;
    expect(r.draft.markers).toEqual([hut(4050, ["a"])]);
    expect(r.draft.fly).toEqual({ reel: {} });
    expect(r.marker).toBe(0);
  });

  it("moves a marker's photo, and an automatic marker it empties goes", () => {
    const auto: TripMarker = { ...at(1000), label: "Photo", poiType: "other", photos: ["a"] };
    const r = placePhotoAt(draft([auto, hut(6000)]), { marker: 0, index: 0 }, at(6000))!;
    expect(r.removed).toEqual([0]);
    expect(r.draft.markers).toEqual([hut(6000, ["a"])]);
    expect(r.marker).toBe(0);
  });

  it("sends it back to Unplaced when the marker there is full", () => {
    const full = hut(4000, Array.from({ length: MAX_PHOTOS_PER_MARKER }, (_, i) => `p${i}`));
    const r = placePhotoAt(draft([full], ["a"]), { tray: 0 }, at(4000))!;
    expect(r.draft.fly.reel?.unplacedPhotos).toEqual(["a"]); expect(r.marker).toBeNull();
    expect(r.why).toBe("full");
  });

  it("says when it went to Unplaced for another reason: the place is not on the route", () => {
    const r = placePhotoAt(draft([], ["a"]), { tray: 0 }, { lat: 25, lng: -97 })!;
    expect(r.marker).toBeNull(); expect(r.why).toBe("off-route");
    const ok = placePhotoAt(draft([], ["a"]), { tray: 0 }, at(4000))!;
    expect(ok.why).toBeNull();
  });

  it("changes nothing for a photo that is not there", () => {
    expect(placePhotoAt(draft([], ["a"]), { tray: 3 }, at(10))).toBeNull();
    expect(placePhotoAt(draft([hut(0)]), { marker: 0, index: 0 }, at(10))).toBeNull();
  });
});

describe("placing one photo where the map was clicked", () => {
  it("makes a marker there, the type an automatic photo marker has, carrying the photo", () => {
    const r = photoOnMap(draft([], ["a", "b"]), "b", { lat: 19.5, lng: -96.5 })!;
    expect(r.draft.markers).toEqual([{ lat: 19.5, lng: -96.5, label: "Photo", poiType: "other", photos: ["b"] }]);
    expect(r.draft.fly.reel?.unplacedPhotos).toEqual(["a"]); expect(r.marker).toBe(0);
  });
  it("does nothing once the photo has left the tray", () => {
    expect(photoOnMap(draft([], ["a"]), "gone", { lat: 1, lng: 1 })).toBeNull();
  });
});

describe("the time under the pointer on the timeline", () => {
  const box = { left: 100, width: 400 };
  it("is the share of the bar's width, clamped to the reel", () => {
    expect(timeAtPointer(300, box, 80)).toBe(40);
    expect(timeAtPointer(50, box, 80)).toBe(0);
    expect(timeAtPointer(900, box, 80)).toBe(80);
  });
  it("is the start for a bar with no width", () => expect(timeAtPointer(300, { left: 0, width: 0 }, 80)).toBe(0));
});
