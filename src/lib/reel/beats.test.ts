import { describe, expect, it } from "vitest";
import { buildBeats, markerBeat, milestoneText, type Beat, type BeatKind } from "@/lib/reel/beats";
import { buildTrack, pointAt, type Track } from "@/lib/reel/track";
import { rampRoute } from "@/lib/reel/fixtures";
import { buildTimeline } from "@/lib/reel/timeline";
import type { TripMarker } from "@/lib/db";

const t = buildTrack(rampRoute(), "to-high-point")!;
const at = (p: number, extra: Partial<TripMarker> = {}): TripMarker => { const q = pointAt(t, p * t.totalM); return { lat: q.lat, lng: q.lng, label: "Hut", poiType: "camp", ...extra }; };
const night = { nightStart: true, firstLightP: 0.71 };
const texts = (b: Beat[], kind: BeatKind) => b.filter((x) => x.kind === kind).map((x) => x.text);

describe("buildBeats", () => {
  it("makes automatic milestones and captions", () => { const b = buildBeats(t, [], {}, night); expect(texts(b, "milestone")).toEqual(["3,500 M · 11,483 FT", "4,000 M · 13,123 FT", "4,500 M · 14,764 FT"]); expect(new Set(texts(b, "caption"))).toEqual(new Set(["Headlamps on", "Halfway by distance · 50% of the climb done", "Steepest stretch · 20% grade", "First light", "High point"])); });
  it("says Summit only with a Summit marker at the top", () => expect(texts(buildBeats(t, [at(1, { poiType: "summit", label: "Top" })], {}, night), "caption")).toContain("Summit"));
  it("says nothing about night for a day story", () => { const c = texts(buildBeats(t, [], {}, { nightStart: false, firstLightP: null }), "caption"); expect(c).not.toContain("Headlamps on"); expect(c).not.toContain("First light"); });
  it("turns automatic beats off", () => expect(buildBeats(t, [], { autoBeats: false }, night)).toEqual([]));
  it("places an on-route marker", () => { const b = buildBeats(t, [at(0.3)], { autoBeats: false }, night); expect(b).toHaveLength(1); expect(b[0]).toMatchObject({ kind: "label", text: "Hut", markerIndex: 0, auto: false }); expect(b[0].p).toBeCloseTo(0.3, 2); });
  it("adds caption and photo beats for a marker", () => expect(buildBeats(t, [at(0.3, { caption: "Coffee", photos: ["a.jpg", "b.jpg"] })], { autoBeats: false }, night).map((x) => x.kind).sort()).toEqual(["caption", "label", "photo"]));
  it("treats a far marker as a landmark", () => { const b = buildBeats(t, [{ lat: 19.2, lng: -96.5, label: "Volcano", poiType: "other", caption: "x", photos: ["a.jpg"] }], { autoBeats: false }, night); expect(b.map((x) => x.kind)).toEqual(["landmark"]); });
  it("marks safety-critical markers unverified", () => { expect(buildBeats(t, [at(0.4, { poiType: "rappel" })], { autoBeats: false }, night)[0].unverified).toBe(true); expect(buildBeats(t, [at(0.4, { poiType: "meetup" })], { autoBeats: false }, night)[0].unverified).toBe(true); expect(buildBeats(t, [at(0.4)], { autoBeats: false }, night)[0].unverified).toBeFalsy(); });
  it("lets a marker's caption replace a nearby automatic one", () => { const c = texts(buildBeats(t, [at(0.5, { caption: "Lunch rock" })], {}, night), "caption"); expect(c).toContain("Lunch rock"); expect(c.some((x) => x.startsWith("Halfway"))).toBe(false); });
  it("drops the share-of-climb caption on a full traverse", () => expect(texts(buildBeats(buildTrack(rampRoute(), "full")!, [], { span: "full" }, night), "caption").some((x) => x.startsWith("Halfway"))).toBe(false));
  it("survives a marker type it does not know", () => expect(buildBeats(t, [at(0.2, { poiType: "heliport" as never })], { autoBeats: false }, night)[0].kind).toBe("label"));

  it("gives every beat a stable, unique id", () => {
    const m = [at(0.3, { caption: "Coffee", photos: ["a.jpg"] }), at(0.6), { lat: 19.2, lng: -96.5, label: "V", poiType: "other" as const }];
    const a = buildBeats(t, m, {}, night), b = buildBeats(t, m, {}, night);
    expect(a.map((x) => x.id)).toEqual(b.map((x) => x.id));
    expect(new Set(a.map((x) => x.id)).size).toBe(a.length);
  });
  it("carries positions, falls back to the type label, and keeps caption/photo with the label", () => {
    const b = buildBeats(t, [at(0.3, { label: "", caption: "C", photos: ["a.jpg"] })], { autoBeats: false }, night);
    expect(b.map((x) => x.kind)).toEqual(["label", "caption", "photo"]);
    expect(b[0].text).toBe("Camp");
    expect(b[0].lat).toBeCloseTo(at(0.3).lat, 6);
    expect(b[1].markerIndex).toBe(0);
    expect(b[2].photos).toEqual(["a.jpg"]);
    expect(buildBeats(t, [at(0.3, { poiType: "rappel", caption: "C" })], { autoBeats: false }, night)[1].unverified).toBe(true);
  });
  it("puts a landmark at p 1 with its own position, unverified when safety-critical", () => {
    const b = buildBeats(t, [{ lat: 19.2, lng: -96.5, label: "V", poiType: "rappel" }], { autoBeats: false }, night);
    expect(b[0]).toMatchObject({ kind: "landmark", p: 1, lat: 19.2, lng: -96.5, unverified: true });
  });
  it("sorts by p", () => { const p = buildBeats(t, [at(0.9), at(0.1)], {}, night).map((x) => x.p); expect(p).toEqual([...p].sort((a, b) => a - b)); });
});

describe("buildBeats honesty", () => {
  it("shows the type label for a whitespace-only label", () => expect(buildBeats(t, [at(0.3, { label: "  " })], { autoBeats: false }, night)[0].text).toBe("Camp"));
  it("ignores a whitespace-only caption and keeps the automatic one", () => {
    const b = buildBeats(t, [at(0.5, { caption: "   " })], {}, night);
    expect(b.filter((x) => x.markerIndex === 0).map((x) => x.kind)).toEqual(["label"]);
    expect(texts(b, "caption").some((x) => x.startsWith("Halfway"))).toBe(true);
  });
  const flat: Track = { points: [{ lat: 19, lng: -97, eleM: 3000 }, { lat: 19.01, lng: -97, eleM: 3000 }], cumM: [0, 1000], totalM: 1000, startEleM: 3000, topEleM: 3000 };
  it("skips Halfway and Steepest on a flat route", () => {
    const c = texts(buildBeats(flat, [], {}, { nightStart: false, firstLightP: null }), "caption");
    expect(c.some((x) => x.startsWith("Halfway") || x.startsWith("Steepest") || x.includes("NaN"))).toBe(false);
  });
  it("places the top caption at the top on a full traverse", () => {
    const up = rampRoute()[0];
    const t2 = buildTrack([[...up, ...[...up].reverse()]], "full")!;
    const top = buildBeats(t2, [], { span: "full" }, night).find((x) => x.id === "auto-top")!;
    expect(top.p).toBeCloseTo(0.5, 1);
  });
  it("keeps the top caption at 0.985 up to the high point", () => expect(buildBeats(t, [], {}, night).find((x) => x.id === "auto-top")!.p).toBe(0.985));
  it("leaves out Headlamps on when headlamps is false", () => expect(texts(buildBeats(t, [], { headlamps: false }, night), "caption")).not.toContain("Headlamps on"));
  it("passes units through to milestones", () => expect(texts(buildBeats(t, [], { units: "metric" }, night), "milestone")[0]).toBe("3,500 M"));
  it("says High point when the Summit marker is far from the top", () => expect(texts(buildBeats(t, [at(0.5, { poiType: "summit" })], {}, night), "caption")).toContain("High point"));
});

describe("milestoneText", () => {
  it("formats by unit", () => {
    expect(milestoneText(4000, "both")).toBe("4,000 M · 13,123 FT");
    expect(milestoneText(4000, "imperial")).toBe("13,123 FT");
    expect(milestoneText(4000, "metric")).toBe("4,000 M");
  });
});

describe("markerBeat", () => {
  it("finds a marker's label, not its card, and nothing for a marker it does not know", () => {
    const b = buildBeats(t, [at(0.2), at(0.6, { caption: "Coffee", photos: ["a.jpg"] })], {}, night);
    expect(markerBeat(b, 1)).toMatchObject({ id: "m1-label", kind: "label" });
    expect(markerBeat(b, 0)?.id).toBe("m0-label");
    expect(markerBeat(b, 2)).toBeUndefined();
  });
  it("lands where the marker's label and caption both show, photo holds and a queued card included", () => {
    for (const photos of [undefined, ["a.jpg", "b.jpg"]]) {
      const markers = [at(0.39, { label: "B", photos: ["c.jpg", "d.jpg", "e.jpg"] }), at(0.4, { caption: "Cap A", photos })];
      const tl = buildTimeline({ track: t, markers, config: { story: "day" } });
      const b = markerBeat(tl.beats, 1)!;
      expect(tl.beats.find((x) => x.id === "m1-caption")!.t).toBe(b.t); // same place, same moment
      const f = tl.frame(b.t + 0.6); // SEEK_INTO_S in StudioTimeline
      expect(f.caption).toMatchObject({ text: "Cap A", opacity: 1 });
      expect(f.labels.find((l) => l.beatId === b.id)!.opacity).toBeGreaterThan(0.5);
    }
  });
  it("uses the landmark beat for a marker off the route", () => {
    expect(markerBeat(buildBeats(t, [{ lat: 19.2, lng: -96.5, label: "V", poiType: "other" }], {}, night), 0)?.kind).toBe("landmark");
  });
});
