import { describe, expect, it } from "vitest";
import type { TripMarker } from "@/lib/db";
import { forSaving, pendingIn, swapPhotos, uploadPending } from "./photo-save";
import { blankDraft, type Draft } from "./useStudio";

const m = (photos: string[], label = "Hut"): TripMarker => ({ lat: 1, lng: 1, label, poiType: "camp", photos });
const draft = (markers: TripMarker[], tray?: string[], photoLinks?: Record<string, string>): Draft =>
  ({ ...blankDraft(), id: "t", markers, fly: tray || photoLinks ? { reel: { ...(tray && { unplacedPhotos: tray }), ...(photoLinks && { photoLinks }) } } : {} });
const file = (name: string) => new File([name], name, { type: "image/jpeg" });
const item = (url: string) => ({ url, file: file(url) });
const okUpload = async (f: File) => ({ url: `https://cdn/${f.name}.jpg` });

describe("the photos of a draft kept on this computer", () => {
  it("counts each kept photo once, on markers and in the tray", () => {
    const held = new Set(["blob:a", "blob:b", "blob:c"]);
    const d = draft([m(["blob:a", "https://cdn/x.jpg"]), m(["blob:b", "blob:a"])], ["blob:b", "blob:z"]);
    expect(pendingIn(d, (u) => held.has(u))).toEqual(["blob:a", "blob:b"]);
    expect(pendingIn(draft([m(["https://cdn/x.jpg"])]), (u) => held.has(u))).toEqual([]);
  });
});

describe("uploading the kept photos", () => {
  it("uploads every photo and maps each local address to its uploaded one", async () => {
    const done: number[] = [];
    const r = await uploadPending([item("a"), item("b"), item("c"), item("d")], okUpload, (n) => done.push(n));
    expect(r.errors).toEqual([]);
    expect([...r.swaps]).toEqual([["a", "https://cdn/a.jpg"], ["b", "https://cdn/b.jpg"], ["c", "https://cdn/c.jpg"], ["d", "https://cdn/d.jpg"]]);
    expect(done).toEqual([1, 2, 3, 4]);
  });

  it("never runs more than three uploads at once", async () => {
    let now = 0, most = 0;
    const slow = async (f: File) => { now++; most = Math.max(most, now); await new Promise((r) => setTimeout(r, 5)); now--; return okUpload(f); };
    await uploadPending(["a", "b", "c", "d", "e", "f", "g"].map(item), slow, () => {});
    expect(most).toBe(3);
  });

  it("keeps going past a failure and says why each failed (a thrown upload too)", async () => {
    const upload = async (f: File) => {
      if (f.name === "b") return { error: "The upload was refused. Check you are signed in as an editor." };
      if (f.name === "c") throw new Error("network");
      return okUpload(f);
    };
    const r = await uploadPending([item("a"), item("b"), item("c")], upload, () => {});
    expect([...r.swaps]).toEqual([["a", "https://cdn/a.jpg"]]);
    expect(r.errors).toEqual(["The upload was refused. Check you are signed in as an editor.", "The upload failed."]);
  });
});

describe("swapping uploaded addresses into a draft", () => {
  it("swaps a photo everywhere it is, on markers, in the tray and as a link's key", () => {
    const d = draft([m(["blob:a", "https://cdn/x.jpg"]), m(["blob:b"])], ["blob:a"], { "blob:a": "https://album/1" });
    const r = swapPhotos(d, new Map([["blob:a", "https://cdn/a.jpg"]]));
    expect(r.markers.map((x) => x.photos)).toEqual([["https://cdn/a.jpg", "https://cdn/x.jpg"], ["blob:b"]]);
    expect(r.fly.reel).toEqual({ unplacedPhotos: ["https://cdn/a.jpg"], photoLinks: { "https://cdn/a.jpg": "https://album/1" } });
    expect(d.markers[0].photos).toEqual(["blob:a", "https://cdn/x.jpg"]); // not mutated
  });

  it("gives back the same draft, and the same markers, when nothing it holds was uploaded", () => {
    const d = draft([m(["https://cdn/x.jpg"])]);
    expect(swapPhotos(d, new Map([["blob:gone", "https://cdn/g.jpg"]]))).toBe(d);
    const two = draft([m(["blob:a"]), m(["https://cdn/x.jpg"])]);
    expect(swapPhotos(two, new Map([["blob:a", "https://cdn/a.jpg"]])).markers[1]).toBe(two.markers[1]);
  });
});

describe("what a save sends", () => {
  it("drops the links of photos no longer in the trip", () => {
    const d = draft([m(["https://cdn/a.jpg"])], undefined, { "https://cdn/a.jpg": "https://album/1", "https://cdn/gone.jpg": "https://album/2" });
    expect(forSaving(d).fly.reel?.photoLinks).toEqual({ "https://cdn/a.jpg": "https://album/1" });
  });

  it("sends no links key, and no reel key, when no link is left", () => {
    expect(forSaving(draft([m([])], undefined, { "https://cdn/gone.jpg": "https://album/2" })).fly).toEqual({});
    const withStory = { ...draft([]), fly: { pitch: 60, reel: { story: "day" as const, photoLinks: { gone: "https://album/2" } } } };
    expect(forSaving(withStory).fly).toEqual({ pitch: 60, reel: { story: "day" } });
  });

  it("is the very same draft when there is nothing to drop (an old trip saves as it was loaded)", () => {
    const old = { ...draft([m(["https://cdn/a.jpg"])]), fly: { intro: "space" as const, pitch: 60 } };
    expect(forSaving(old)).toBe(old);
    const linked = draft([m(["https://cdn/a.jpg"])], undefined, { "https://cdn/a.jpg": "https://album/1" });
    expect(forSaving(linked)).toBe(linked);
  });
});
