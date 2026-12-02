import { beforeEach, describe, expect, it } from "vitest";
import type { Trip } from "@/lib/db";
import { rampRoute } from "@/lib/reel/fixtures";
import { buildTrack, pointAt } from "@/lib/reel/track";
import { CAPTION_MAX, needsStory, reelOf, storedCaption, useStudio } from "./useStudio";

const s = () => useStudio.getState();
const mk = (label: string) => ({ lat: 1, lng: 2, label, poiType: "camp" as const });
const plot = (markers = [{ lat: 9, lng: 9, label: "File", poiType: "water" as const }]) =>
  ({ title: "T", route: rampRoute(), markers, distanceM: 10, gainM: 5 });

describe("useStudio", () => {
  beforeEach(() => useStudio.setState(useStudio.getInitialState()));

  it("marks the draft dirty on any edit", () => { s().newTrip(); expect(s().dirty).toBe(false); s().patch({ title: "Baker" }); expect(s().dirty).toBe(true); });
  it("parks navigation while there are unsaved changes", () => { s().newTrip(); s().patch({ title: "x" }); let ran = 0; s().guarded(() => ran++); expect(ran).toBe(0); expect(s().pendingNav).not.toBeNull(); s().confirmNav(); expect(ran).toBe(1); expect(s().pendingNav).toBeNull(); });
  it("navigates at once when clean", () => { s().newTrip(); let ran = 0; s().guarded(() => ran++); expect(ran).toBe(1); });
  it("drops parked navigation on cancel", () => { s().newTrip(); s().patch({ title: "x" }); let ran = 0; s().guarded(() => ran++); s().cancelNav(); expect(ran).toBe(0); expect(s().pendingNav).toBeNull(); });
  it("keeps hand-placed markers when a route is replaced", () => {
    s().newTrip(); s().addMarker(mk("Mine")); s().applyImport(plot());
    expect(s().draft!.markers.map((m) => m.label)).toEqual(["Mine"]); expect(s().draft!.summitM).toBe(5000);
  });
  it("takes the file's markers when there were none, and its title only if empty", () => {
    s().newTrip(); s().applyImport(plot());
    expect(s().draft!.markers.map((m) => m.label)).toEqual(["File"]); expect(s().draft!.title).toBe("T"); expect(s().dirty).toBe(true);
    s().patch({ title: "Mine" }); s().applyImport({ ...plot(), title: "Other" }); expect(s().draft!.title).toBe("Mine");
  });
  it("keeps the route array identity when an edit does not touch the route", () => {
    s().newTrip(); s().applyImport(plot()); const r = s().draft!.route;
    s().patch({ title: "a" }); s().patchFly({ pitch: 50 }); s().patchReel({ weather: "rain" });
    s().addMarker(mk("A")); s().patchMarker(0, { label: "B" }); s().removeMarker(0); s().selectMarker(null);
    expect(s().draft!.route).toBe(r);
  });
  it("merges reel settings without losing fly-by ones", () => { s().newTrip(); s().patchFly({ pitch: 60 }); s().patchReel({ weather: "snow" }); s().patchReel({ story: "day" }); expect(s().draft!.fly).toEqual({ pitch: 60, reel: { weather: "snow", story: "day" } }); });
  it("removes a reel key patched to undefined", () => { s().newTrip(); s().patchReel({ story: "day" }); s().patchReel({ story: undefined }); expect("story" in reelOf(s().draft)).toBe(false); expect(s().draft!.fly).toStrictEqual({}); });
  it("asks for a story until one is chosen or the day is known", () => { s().newTrip(); expect(needsStory(s().draft)).toBe(true); s().patchReel({ story: "day" }); expect(needsStory(s().draft)).toBe(false); s().patchReel({ story: undefined, date: "2026-07-14", startClock: "01:00", summitClock: "07:05" }); expect(needsStory(s().draft)).toBe(false); });
  it("needs no story when there is no draft", () => { expect(needsStory(null)).toBe(false); expect(reelOf(null)).toEqual({}); });
  it("opens the markers section when a marker is selected", () => { s().newTrip(); s().addMarker(mk("A")); s().selectMarker(0); expect(s().section).toBe("markers"); expect(s().selectedMarker).toBe(0); });
  it("clears the selection when its marker is removed", () => { s().newTrip(); s().addMarker(mk("A")); s().selectMarker(0); s().removeMarker(0); expect(s().selectedMarker).toBeNull(); });
  it("shifts the selection down when an earlier marker is removed", () => { s().newTrip(); s().addMarker(mk("A")); s().addMarker(mk("B")); s().selectMarker(1); s().removeMarker(0); expect(s().selectedMarker).toBe(0); s().addMarker(mk("C")); s().selectMarker(0); s().removeMarker(1); expect(s().selectedMarker).toBe(0); });
  it("stores a caption trimmed, at most 80 characters, and drops an empty one", () => {
    s().newTrip(); s().addMarker(mk("A"));
    s().patchMarker(0, { caption: "  Sign the book  " }); expect(s().draft!.markers[0].caption).toBe("Sign the book");
    s().patchMarker(0, { caption: "x".repeat(100) }); expect(s().draft!.markers[0].caption).toHaveLength(CAPTION_MAX);
    s().patchMarker(0, { caption: "   " }); expect("caption" in s().draft!.markers[0]).toBe(false);
    s().patchMarker(0, { caption: "Back" }); s().patchMarker(0, { caption: undefined }); expect("caption" in s().draft!.markers[0]).toBe(false);
  });
  it("normalises a caption the same way the store keeps it", () => {
    expect(storedCaption("  a  ")).toBe("a"); expect(storedCaption("   ")).toBeUndefined(); expect(storedCaption(undefined)).toBeUndefined();
    expect(storedCaption("Sign the book ")).toBe("Sign the book");
  });
  it("keeps the caption when a marker becomes safety-critical", () => {
    s().newTrip(); s().addMarker(mk("A")); s().patchMarker(0, { caption: "Two bolts" }); s().patchMarker(0, { poiType: "anchor" });
    expect(s().draft!.markers[0]).toMatchObject({ poiType: "anchor", caption: "Two bolts" });
  });
  it("selects a marker as it is added", () => { s().newTrip(); s().addMarker(mk("A")); expect(s().selectedMarker).toBe(0); s().addMarker(mk("B")); expect(s().selectedMarker).toBe(1); });
  it("leaves no selection behind after a trip switch, even on a trip with fewer markers", () => {
    s().newTrip(); s().addMarker(mk("A")); s().addMarker(mk("B")); s().selectMarker(1); s().newTrip(); expect(s().selectedMarker).toBeNull();
  });
  it("opens a trip saved by the old Studio", () => { const old = { id: "1", slug: "a", title: "A", region: "", route: rampRoute(), markers: [{ lat: 1, lng: 2, label: "L", poiType: "camp" }], color: "#57eaff", summitM: 5000, distanceM: 1, gainM: 1, autoplay: true, published: true, fly: { intro: "space" }, createdAt: "" } as Trip; s().selectTrip(old); expect(reelOf(s().draft)).toEqual({}); expect(needsStory(s().draft)).toBe(true); expect(s().draft!.fly.intro).toBe("space"); });
  it("selecting or starting a trip resets the ui but keeps the view", () => {
    s().newTrip(); s().setView("reel"); s().patch({ title: "x" }); s().setError("boom"); s().setPlaying(true); s().selectMarker(0);
    useStudio.setState({ addMode: true }); s().newTrip();
    expect(s()).toMatchObject({ dirty: false, error: "", addMode: false, selectedMarker: null, playing: false, view: "reel" });
  });
  it("loads the demo route unsaved", () => { s().loadDemo(); expect(s().draft!.id).toBeUndefined(); expect(s().draft!.route[0].length).toBeGreaterThan(100); expect(s().dirty).toBe(true); });
  it("markSaved adopts the saved trip, updates the list and clears dirty and busy", () => {
    s().newTrip(); s().patch({ title: "x" }); useStudio.setState({ busy: true });
    const old = { id: "1", slug: "x", title: "x", region: "", route: rampRoute(), markers: [], color: "#57eaff", summitM: 5000, distanceM: 1, gainM: 1, autoplay: true, published: false, fly: {}, createdAt: "2026-01-01" } as Trip;
    s().setTrips([{ ...old, id: "0", createdAt: "2025-01-01" }]); s().markSaved(old, s().draft, s().opened);
    expect(s().draft).toMatchObject({ id: "1", slug: "x" }); expect(s().dirty).toBe(false); expect(s().busy).toBe(false);
    expect(s().trips.map((t) => t.id)).toEqual(["1", "0"]);
    s().markSaved({ ...old, title: "y" }, s().draft, s().opened); expect(s().trips.map((t) => t.title)).toEqual(["y", "x"]);
    expect(s().trips).toHaveLength(2);
  });
  const saved = () => ({ id: "1", slug: "x", title: "x", region: "", route: rampRoute(), markers: [], color: "#57eaff", summitM: 5000, distanceM: 1, gainM: 1, autoplay: true, published: true, fly: {}, createdAt: "2026-01-01" } as Trip);
  it("markSaved keeps the draft's route array so the map does not re-frame", () => {
    s().newTrip(); s().applyImport(plot()); const r = s().draft!.route;
    s().markSaved(saved(), s().draft, s().opened); expect(s().draft!.route).toBe(r); expect(s().draft!.published).toBe(true);
  });
  it("markSaved keeps an edit made while the save was in flight, and leaves it dirty", () => {
    s().newTrip(); s().patch({ title: "x" }); const from = s().draft, at = s().opened;
    s().patch({ region: "typed during save" }); s().markSaved(saved(), from, at);
    expect(s().draft).toMatchObject({ id: "1", region: "typed during save" }); expect(s().dirty).toBe(true);
  });
  it("markSaved after a trip switch leaves the newly opened draft alone", () => {
    const other = { ...saved(), id: "2", slug: "other", published: false, title: "Other" };
    s().newTrip(); s().patch({ title: "A" }); useStudio.setState({ busy: true });
    const from = s().draft, at = s().opened;
    s().selectTrip(other); s().markSaved(saved(), from, at);
    expect(s().draft).toMatchObject({ id: "2", slug: "other", published: false, title: "Other" });
    expect(s().dirty).toBe(false); expect(s().busy).toBe(false); expect(s().trips.map((t) => t.id)).toContain("1");
    s().newTrip(); const at2 = s().opened; s().loadDemo(); s().markSaved({ ...saved(), id: "3" }, null, at2);
    expect(s().draft!.id).toBeUndefined(); expect(s().dirty).toBe(true);
  });
  it("markSaved with no open draft keeps the editor closed and clears busy", () => {
    useStudio.setState({ busy: true }); s().markSaved(saved(), null, s().opened);
    expect(s().draft).toBeNull(); expect(s().busy).toBe(false); expect(s().trips.map((t) => t.id)).toEqual(["1"]);
  });
  it("dropTrip removes the trip and closes it clean when it was open", () => {
    const t = saved(); s().setTrips([t, { ...t, id: "2" }]); s().selectTrip(t); s().patch({ title: "y" });
    s().dropTrip("2"); expect(s().draft!.id).toBe("1"); expect(s().dirty).toBe(true);
    s().dropTrip("1"); expect(s().draft).toBeNull(); expect(s().dirty).toBe(false); expect(s().trips).toHaveLength(0);
  });
  it("dropTrip on the open trip resets like any trip change: stops play, ends per-trip work, drops a parked prompt", () => {
    const t = saved(); s().setTrips([t]); s().selectTrip(t); s().patch({ title: "y" }); s().setPlaying(true); s().guarded(() => {});
    const at = s().opened; s().dropTrip("1");
    expect(s()).toMatchObject({ draft: null, dirty: false, playing: false, pendingNav: null, selectedMarker: null, addMode: false });
    expect(s().opened).toBe(at + 1);
    // Photos that finish uploading for the deleted trip land nowhere, not on the next draft.
    s().newTrip(); expect(s().addPhotos([{ url: "https://x/a.jpg" }], at)).toBeNull();
  });
  it("markSaved keeps a publish switch flipped while the save was in flight", () => {
    s().newTrip(); s().patch({ title: "x" }); const from = s().draft, at = s().opened;
    s().patch({ published: true }); s().markSaved({ ...saved(), published: false }, from, at);
    expect(s().draft!.published).toBe(true); expect(s().dirty).toBe(true);
    const now = s().draft; s().markSaved({ ...saved(), published: true }, now, at); expect(s().draft!.published).toBe(true); expect(s().dirty).toBe(false);
  });
  it("drops a parked unsaved-changes prompt once nothing is unsaved: after Save, a trip switch or a delete", () => {
    const park = () => { s().patch({ title: "z" }); s().guarded(() => {}); expect(s().pendingNav).not.toBeNull(); };
    s().newTrip(); park(); s().markSaved(saved(), s().draft, s().opened); expect(s().pendingNav).toBeNull();
    park(); s().selectTrip({ ...saved(), id: "2" }); expect(s().pendingNav).toBeNull();
    park(); s().newTrip(); expect(s().pendingNav).toBeNull();
    park(); s().loadDemo(); expect(s().pendingNav).toBeNull();
    s().selectTrip(saved()); park(); s().dropTrip("1"); expect(s().pendingNav).toBeNull();
    // An edit typed during the save keeps the draft unsaved, so the prompt stays.
    s().newTrip(); park(); const from = s().draft; s().patch({ region: "r" }); s().markSaved(saved(), from, s().opened); expect(s().pendingNav).not.toBeNull();
  });
  it("ignores removing a marker that does not exist", () => {
    s().removeMarker(0); expect(s().draft).toBeNull();
    s().newTrip(); s().addMarker(mk("A")); s().selectMarker(0); useStudio.setState({ dirty: false });
    s().removeMarker(3); s().removeMarker(-1);
    expect(s().draft!.markers).toHaveLength(1); expect(s().selectedMarker).toBe(0); expect(s().dirty).toBe(false);
  });
  it("counts each opened draft so panels can drop per-trip confirms", () => {
    const n = s().opened; s().newTrip(); s().selectTrip(saved()); s().loadDemo(); expect(s().opened).toBe(n + 3);
    s().patch({ title: "z" }); expect(s().opened).toBe(n + 3);
  });
  it("keeps the team list across trip switches", () => {
    s().setTeam([{ id: "u", handle: "me", isAdmin: false }], ["a@b.c"]); s().newTrip();
    expect(s().editors).toHaveLength(1); expect(s().invites).toEqual(["a@b.c"]);
  });
});

describe("useStudio photos", () => {
  beforeEach(() => useStudio.setState(useStudio.getInitialState()));
  const t = buildTrack(rampRoute(), "full")!;
  const at = (p: number, url: string) => { const q = pointAt(t, p * t.totalM); return { url, lat: q.lat, lng: q.lng }; };
  const trip = (id: string) => ({ id, slug: id, title: id, region: "", route: rampRoute(), markers: [], color: "#57eaff", summitM: 5000, distanceM: 1, gainM: 1, autoplay: true, published: false, fly: {}, createdAt: "" } as Trip);
  const tray = () => reelOf(s().draft).unplacedPhotos;
  const photos = (i: number) => s().draft!.markers[i].photos;

  it("places photos by position, sends the rest to Unplaced, and marks the draft unsaved", () => {
    s().selectTrip(trip("a"));
    expect(s().addPhotos([at(0.4, "a"), { url: "b" }], s().opened)).toEqual({ placed: 1, full: 0 });
    expect(s().draft!.markers).toHaveLength(1); expect(photos(0)).toEqual(["a"]); expect(tray()).toEqual(["b"]); expect(s().dirty).toBe(true);
  });
  // The guard against a trip switch mid-upload: the finished photos never land on the newly opened trip.
  it("drops photos that finish after a different trip was opened", () => {
    s().selectTrip(trip("a")); const dropped = s().opened;
    s().selectTrip(trip("b"));
    expect(s().addPhotos([at(0.4, "a"), { url: "b" }], dropped)).toBeNull();
    expect(s().draft).toMatchObject({ id: "b", markers: [] }); expect(tray()).toBeUndefined(); expect(s().dirty).toBe(false);
    s().newTrip(); expect(s().addPhotos([{ url: "c" }], dropped)).toBeNull(); expect(s().dirty).toBe(false);
  });
  it("adds photos to one marker up to eight, the overflow to Unplaced", () => {
    s().selectTrip(trip("a")); s().addMarker({ lat: 0, lng: 0, label: "Far", poiType: "camp", photos: ["x"] });
    const nine = Array.from({ length: 9 }, (_, i) => ({ url: `p${i}` }));
    expect(s().addPhotos(nine, s().opened, 0)).toEqual({ placed: 7, full: 2 });
    expect(photos(0)).toEqual(["x", "p0", "p1", "p2", "p3", "p4", "p5", "p6"]); expect(tray()).toEqual(["p7", "p8"]);
  });
  it("moves a tray photo onto a marker, and refuses a full one", () => {
    s().selectTrip(trip("a")); s().addPhotos([at(0.4, "a"), { url: "b" }, { url: "c" }], s().opened);
    expect(s().movePhoto({ tray: 1 }, 0)).toBe(true); expect(photos(0)).toEqual(["a", "c"]); expect(tray()).toEqual(["b"]);
    expect(s().movePhoto({ tray: 0 }, 0, 0)).toBe(true); expect(photos(0)).toEqual(["b", "a", "c"]); expect("unplacedPhotos" in reelOf(s().draft)).toBe(false);
    s().patchMarker(0, { photos: Array.from({ length: 8 }, (_, i) => `f${i}`) }); s().addPhotos([{ url: "z" }], s().opened);
    expect(s().movePhoto({ tray: 0 }, 0)).toBe(false); expect(tray()).toEqual(["z"]); expect(photos(0)).toHaveLength(8);
  });
  it("reorders a marker's photos, even a full one", () => {
    s().selectTrip(trip("a")); s().addMarker({ lat: 0, lng: 0, label: "M", poiType: "camp", photos: ["a", "b", "c"] });
    s().movePhoto({ marker: 0, index: 0 }, 0, 1); expect(photos(0)).toEqual(["b", "a", "c"]);
    s().movePhoto({ marker: 0, index: 2 }, 0, 0); expect(photos(0)).toEqual(["c", "b", "a"]);
    s().patchMarker(0, { photos: Array.from({ length: 8 }, (_, i) => `f${i}`) });
    expect(s().movePhoto({ marker: 0, index: 7 }, 0, 0)).toBe(true); expect(photos(0)![0]).toBe("f7");
  });
  it("removes only the reference, and leaves no empty list behind", () => {
    s().selectTrip(trip("a")); s().addMarker({ lat: 0, lng: 0, label: "M", poiType: "camp", photos: ["a"] }); s().addPhotos([{ url: "b" }], s().opened);
    useStudio.setState({ dirty: false });
    s().removePhoto({ marker: 0, index: 0 }); expect("photos" in s().draft!.markers[0]).toBe(false); expect(s().dirty).toBe(true);
    s().removePhoto({ tray: 0 }); expect("unplacedPhotos" in reelOf(s().draft)).toBe(false);
  });
  it("never changes a marker's place, name or type", () => {
    s().selectTrip(trip("a")); const q = pointAt(t, 0.4 * t.totalM);
    s().addMarker({ lat: q.lat, lng: q.lng, label: "Anchors", poiType: "anchor" }); s().addPhotos([at(0.4, "a")], s().opened);
    expect(s().draft!.markers).toEqual([{ lat: q.lat, lng: q.lng, label: "Anchors", poiType: "anchor", photos: ["a"] }]);
  });
});
