import { describe, expect, it } from "vitest";
import type { TripMarker } from "@/lib/db";
import { rampRoute } from "./fixtures";
import { buildTimeline, LONG_REEL_S } from "./timeline";
import { buildTrack, pointAt } from "./track";
import type { ReelConfig } from "./types";

const track = buildTrack(rampRoute(), "to-high-point")!;
const mk = (p: number, photos: string[], extra: Partial<TripMarker> = {}): TripMarker => { const q = pointAt(track, p * track.totalM); return { lat: q.lat, lng: q.lng, label: "M", poiType: "other", photos, ...extra }; };
const build = (config: ReelConfig = {}, markers: TripMarker[] = []) => buildTimeline({ track, markers, config });

describe("buildTimeline", () => {
  it("is 52 s with no summit moment", () => expect(build({ summitMoment: false }).totalS).toBe(52));
  it("adds the summit moment by default", () => expect(build().totalS).toBe(56));
  it("adds the opening", () => { expect(build({ opening: "space", summitMoment: false }).totalS).toBe(56); expect(build({ opening: "region", summitMoment: false }).totalS).toBe(53); });
  it("adds 1.6 s for each photo after the first", () => { expect(build({ summitMoment: false }, [mk(0.3, ["a"])]).totalS).toBe(52); expect(build({ summitMoment: false }, [mk(0.3, ["a", "b", "c"])]).totalS).toBeCloseTo(55.2); });
  it("starts on the title and ends at the top", () => { const tl = build(); expect(tl.frame(0).phase).toBe("title"); expect(tl.frame(0).titleOpacity).toBe(1); expect(tl.frame(tl.totalS - 6.01).progress).toBe(1); });
  it("is a pure function of time", () => { const tl = build({ story: "alpine-start" }, [mk(0.3, ["a", "b"])]); expect(tl.frame(20)).toEqual(tl.frame(20)); });
  it("never runs backwards during the climb", () => { const tl = build({}, [mk(0.3, ["a", "b", "c"])]); let last = 0; for (let s = 6; s < tl.totalS - 10; s += 0.25) { const p = tl.frame(s).progress; expect(p).toBeGreaterThanOrEqual(last); last = p; } });
  it("holds the climb while photos step", () => { const tl = build({ summitMoment: false }, [mk(0.3, ["a", "b", "c"])]); const b = tl.beats.find((x) => x.kind === "photo")!; const seen = new Set<number>(); let held = 0, prev = -1; for (let s = b.t; s < b.t + 8; s += 0.1) { const f = tl.frame(s); if (f.card) seen.add(f.card.index); if (f.progress === prev) held++; prev = f.progress; } expect([...seen].sort()).toEqual([0, 1, 2]); expect(held).toBeGreaterThan(25); });
  it("is night at the start of an alpine start and day at the end", () => { const tl = build({ story: "alpine-start" }); expect(tl.frame(7).tod).toBeLessThan(0.2); expect(tl.frame(tl.totalS).tod).toBe(1); expect(tl.frame(7).lamps.length).toBe(10); });
  it("has no lamps and no night for a day story", () => { const tl = build({ story: "day" }); expect(tl.frame(20).tod).toBe(1); expect(tl.frame(20).lamps).toEqual([]); expect(tl.beats.some((b) => b.text === "Headlamps on")).toBe(false); });
  it("defaults to day when no story was chosen", () => expect(build().frame(20).tod).toBe(1)); // nothing shown that nobody chose
  it("follows the real sun when the day is known", () => { const tl = build({ date: "2026-07-14", startClock: "01:00", summitClock: "07:05", utcOffsetMin: -360 }); expect(tl.frame(7).tod).toBe(0); expect(tl.frame(7).sunAzimuthDeg).not.toBeNull(); expect(tl.frame(6).hud.clock).toBe("1:00 AM"); expect(tl.frame(tl.totalS - 11).tod).toBeGreaterThan(0.7); });
  it("shows no clock without times", () => expect(build({ story: "alpine-start" }).frame(20).hud.clock).toBeNull());
  it("gives every beat a time inside the reel, in order", () => { const tl = build({}, [mk(0.3, ["a"]), mk(0.6, [], { caption: "Rest" })]); const ts = tl.beats.filter((b) => b.kind !== "landmark").map((b) => b.t); expect(ts).toEqual([...ts].sort((a, b) => a - b)); expect(Math.max(...ts)).toBeLessThan(tl.totalS); });
  it("reports numbers a HUD can print", () => { const f = build().frame(26); for (const v of Object.values({ ...f.hud, clock: 0 })) expect(Number.isFinite(v as number)).toBe(true); });
  // Review Focus 4. The two cards that wait hold 1.6 s for every photo (their first has no moving time): 52 + 3.2 + 3.2 + 3.2.
  it("plays crowded photo markers one after another", () => { const tl = build({ summitMoment: false }, [mk(0.3, ["a", "b", "c"]), mk(0.3, ["d", "e"]), mk(0.303, ["f", "g"])]); expect(tl.totalS).toBeCloseTo(61.6); for (let s = 0; s < tl.totalS; s += 0.1) { const f = tl.frame(s); if (f.card) expect(f.card.index).toBeLessThan(f.card.photos.length); } });
  it("shows every photo of colliding cards for at least a second, one card after another", () => {
    const watch = (markers: TripMarker[]) => {
      const tl = build({ summitMoment: false }, markers), seen = new Map<string, number>(), order: string[] = [];
      for (let s = 0; s <= tl.totalS; s += 0.1) {
        const c = tl.frame(s).card;
        if (!c) continue;
        const url = c.photos[c.index];
        seen.set(url, (seen.get(url) ?? 0) + 1);
        if (order.at(-1) !== c.photos.join()) order.push(c.photos.join());
      }
      for (const m of markers) for (const url of m.photos!) expect(seen.get(url) ?? 0, url).toBeGreaterThanOrEqual(10);
      expect(order).toEqual(markers.map((m) => m.photos!.join())); // each card once, in beat order
    };
    watch([mk(0.3, ["a", "b", "c"]), mk(0.3, ["d", "e"]), mk(0.303, ["f", "g"])]);
    watch([mk(0.5, ["h", "i"]), mk(0.5, ["j", "k", "l"])]);
    watch([mk(0.97, ["m", "n"]), mk(0.98, ["o"])]);
  });
  it("accepts markers at the very start and the very top", () => { const tl = build({}, [mk(0, ["a", "b"]), mk(1, ["c", "d"], { poiType: "summit" })]); expect(Number.isFinite(tl.totalS)).toBe(true); expect(tl.frame(tl.totalS - 8).phase).toBe("summit"); expect(tl.frame(tl.totalS - 8).card?.photos).toEqual(["c", "d"]); });
  it("flags a long reel", () => expect(build({}, Array.from({ length: 4 }, (_, i) => mk(0.2 + i * 0.15, ["1", "2", "3", "4", "5", "6", "7", "8"]))).totalS).toBeGreaterThan(LONG_REEL_S));

  it("adds empty placeholder cards only when no marker has photos", () => {
    const photos = (markers: TripMarker[]) => buildTimeline({ track, markers, config: {}, placeholderCards: true }).beats.filter((b) => b.kind === "photo").map((b) => b.photos);
    expect(photos([])).toEqual([[], []]);
    expect(photos([mk(0.3, ["a"])])).toEqual([["a"]]);
  });
  it("has no summit on a full traverse", () => {
    const full = buildTrack(rampRoute(), "full")!;
    const tl = buildTimeline({ track: full, markers: [], config: { span: "full" } });
    expect(tl.totalS).toBe(52);
    for (let s = 0; s <= tl.totalS; s += 0.1) expect(tl.frame(s).phase).not.toBe("summit");
  });
});
