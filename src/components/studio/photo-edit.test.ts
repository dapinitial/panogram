import { beforeEach, describe, expect, it } from "vitest";
import type { TripMarker } from "@/lib/db";
import { addPhotos, dropTarget, movePhoto, removePhoto, selectionAfter, unsavablePhotos } from "./photo-edit";
import { blankDraft, useStudio, type Draft } from "./useStudio";

const auto = (photos: string[]): TripMarker => ({ lat: 1, lng: 1, label: "Photo", poiType: "other", photos });
const draft = (markers: TripMarker[], tray?: string[]): Draft => ({ ...blankDraft(), id: "t", markers, fly: tray ? { reel: { unplacedPhotos: tray } } : {} });

describe("photo edits", () => {
  it("removes an automatic photo marker once its last photo leaves", () => {
    expect(removePhoto(draft([auto(["a"])]), { marker: 0, index: 0 })).toMatchObject({ draft: { markers: [] }, removed: [0] });
    const r = movePhoto(draft([auto(["a"]), { ...auto(["b"]), label: "Hut" }]), { marker: 0, index: 0 }, 1)!;
    expect(r.removed).toEqual([0]); expect(r.draft.markers).toEqual([{ ...auto(["b", "a"]), label: "Hut" }]);
    expect(movePhoto(draft([auto(["a"])]), { marker: 0, index: 0 }, "tray")).toMatchObject({ draft: { markers: [], fly: { reel: { unplacedPhotos: ["a"] } } } });
  });
  it("keeps a marker someone named, retyped or captioned", () => {
    for (const m of [{ ...auto(["a"]), label: "Hut" }, { ...auto(["a"]), poiType: "camp" as const }, { ...auto(["a"]), caption: "Lunch" }]) {
      const r = removePhoto(draft([m]), { marker: 0, index: 0 })!;
      expect(r.removed).toEqual([]); expect(r.draft.markers).toHaveLength(1); expect("photos" in r.draft.markers[0]).toBe(false);
    }
  });
  it("never removes an automatic marker that had no photos to begin with", () => {
    const d = draft([auto([]), auto(["a"])]);
    expect(removePhoto(d, { marker: 1, index: 0 })!.draft.markers).toHaveLength(1);
    expect(movePhoto(draft([{ lat: 1, lng: 1, label: "Photo", poiType: "other" }, auto(["a"])]), { marker: 1, index: 0 }, 0)!.removed).toEqual([1]);
  });
  it("sends a marker's photo back to Unplaced, and refuses tray to tray", () => {
    const r = movePhoto(draft([{ ...auto(["a", "b"]), label: "Hut" }], ["x"]), { marker: 0, index: 1 }, "tray")!;
    expect(r.draft.fly.reel?.unplacedPhotos).toEqual(["x", "b"]); expect(r.draft.markers[0].photos).toEqual(["a"]);
    expect(movePhoto(draft([], ["x"]), { tray: 0 }, "tray")).toBeNull();
  });
  it("changes nothing for a photo or marker that is not there", () => {
    const d = draft([auto(["a"])], ["x"]);
    expect(removePhoto(d, { marker: 0, index: 3 })).toBeNull(); expect(removePhoto(d, { marker: 4, index: 0 })).toBeNull();
    expect(removePhoto(d, { tray: 2 })).toBeNull(); expect(removePhoto(d, { tray: -1 })).toBeNull();
    expect(movePhoto(d, { marker: 0, index: 5 }, 0)).toBeNull(); expect(movePhoto(d, { tray: 0 }, 9)).toBeNull();
  });
  it("moves the selection with removed markers", () => {
    expect(selectionAfter(2, [0])).toBe(1); expect(selectionAfter(0, [0])).toBeNull(); expect(selectionAfter(0, [1])).toBe(0); expect(selectionAfter(null, [0])).toBeNull();
  });
  it("adds to one marker up to eight", () => expect(addPhotos(draft([{ ...auto(["a"]), label: "Hut" }]), Array.from({ length: 9 }, (_, i) => ({ url: `p${i}` })), 0).placed).toBe(7));
  it("sends a drop onto a marker to that marker where it is now, or to Unplaced once it is gone", () => {
    const a = { ...auto([]), label: "A" }, b = { ...auto([]), label: "B" };
    expect(dropTarget([a, b], b)).toBe(1);
    expect(dropTarget([b], b)).toBe(0); // an earlier marker was removed during the upload
    expect(dropTarget([a], b)).toBe("tray"); // its own marker was removed
    expect(dropTarget([a, b], undefined)).toBeUndefined(); // a drop on the list: placed by position
    const d = addPhotos(draft([a], ["x"]), [{ url: "p1", lat: 1, lng: 1 }], "tray");
    expect(d.placed).toBe(0); expect(d.draft.markers).toEqual([a]); expect(d.draft.fly.reel?.unplacedPhotos).toEqual(["x", "p1"]);
  });
  it("drops a removed photo's link, unless the same photo is still elsewhere in the trip", () => {
    const linked = (markers: TripMarker[], tray?: string[]): Draft => {
      const d = draft(markers, tray);
      return { ...d, fly: { reel: { ...d.fly.reel, photoLinks: { a: "https://album/a", b: "https://album/b" } } } };
    };
    expect(removePhoto(linked([{ ...auto(["a", "b"]), label: "Hut" }]), { marker: 0, index: 0 })!.draft.fly.reel).toEqual({ photoLinks: { b: "https://album/b" } });
    expect(removePhoto(linked([{ ...auto(["a"]), label: "Hut" }], ["a"]), { tray: 0 })!.draft.fly.reel?.photoLinks).toEqual({ a: "https://album/a", b: "https://album/b" });
    const last = removePhoto({ ...draft([{ ...auto(["a"]), label: "Hut" }]), fly: { pitch: 50, reel: { photoLinks: { a: "https://album/a" } } } }, { marker: 0, index: 0 })!;
    expect(last.draft.fly).toEqual({ pitch: 50 }); // no links left: no key, and no empty reel
  });
  it("finds every photo address a trip must not be saved with", () => {
    const d = draft([{ ...auto(["https://x.supabase.co/a.jpg", "blob:http://localhost:3000/1"]), label: "Hut" }], ["data:image/jpeg;base64,AA", "http://plain/b.jpg", "HTTPS://ok/c.jpg"]);
    expect(unsavablePhotos(d)).toEqual(["blob:http://localhost:3000/1", "data:image/jpeg;base64,AA", "http://plain/b.jpg"]);
    expect(unsavablePhotos(draft([]))).toEqual([]);
  });
});

describe("store photo actions", () => {
  beforeEach(() => useStudio.setState(useStudio.getInitialState()));
  const s = () => useStudio.getState();
  it("leaves the draft saved when a remove finds nothing to remove", () => {
    useStudio.setState({ draft: draft([auto(["a"])]), dirty: false });
    s().removePhoto({ marker: 0, index: 5 }); s().removePhoto({ tray: 0 }); expect(s().dirty).toBe(false);
  });
  it("clears the selection when its emptied automatic marker goes, and shifts it past one that went before it", () => {
    useStudio.setState({ draft: draft([auto(["a"]), { ...auto(["b"]), label: "Hut" }]), selectedMarker: 0 });
    s().removePhoto({ marker: 0, index: 0 }); expect(s().selectedMarker).toBeNull(); expect(s().draft!.markers).toHaveLength(1);
    useStudio.setState({ draft: draft([auto(["a"]), { ...auto(["b"]), label: "Hut" }]), selectedMarker: 1 });
    s().movePhoto({ marker: 0, index: 0 }, 1); expect(s().selectedMarker).toBe(0); expect(s().dirty).toBe(true);
  });
});
