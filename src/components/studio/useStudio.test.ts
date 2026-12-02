import { beforeEach, describe, expect, it } from "vitest";
import type { Trip } from "@/lib/db";
import { rampRoute } from "@/lib/reel/fixtures";
import { CAPTION_MAX, needsStory, reelOf, useStudio } from "./useStudio";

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
  it("removes a reel key patched to undefined", () => { s().newTrip(); s().patchReel({ story: "day" }); s().patchReel({ story: undefined }); expect("story" in reelOf(s().draft)).toBe(false); expect(s().draft!.fly).toEqual({ reel: {} }); });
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
