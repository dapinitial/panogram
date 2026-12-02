import { describe, expect, it } from "vitest";
import type { TripMarker } from "@/lib/db";
import { outAndBackRoute, rampRoute } from "./fixtures";
import { sunPosition } from "@/lib/sun";
import { fitZoom } from "./camera";
import { minutesAt, utcOffsetMin } from "./clock";
import { buildTimeline, LONG_REEL_S } from "./timeline";
import { buildTrack, pointAt } from "./track";
import type { ReelCamera, ReelConfig, ReelFrame, Timeline } from "./types";

const track = buildTrack(rampRoute(), "to-high-point")!;
const mk = (p: number, photos: string[], extra: Partial<TripMarker> = {}): TripMarker => { const q = pointAt(track, p * track.totalM); return { lat: q.lat, lng: q.lng, label: "M", poiType: "other", photos, ...extra }; };
const build = (config: ReelConfig = {}, markers: TripMarker[] = []) => buildTimeline({ track, markers, config });
// Sampled at 30 frames a second: how long a photo is fully shown, and the most a caption or a label ever shows.
const frames = (tl: Timeline) => Array.from({ length: Math.floor(tl.totalS * 30) + 1 }, (_, i) => tl.frame(i / 30));
const fullS = (tl: Timeline, url: string) => frames(tl).filter((f) => f.card && f.card.photos[f.card.index] === url && f.card.opacity >= 0.999).length / 30;
const maxCaption = (tl: Timeline, text: string) => Math.max(0, ...frames(tl).map((f) => (f.caption?.text === text ? f.caption.opacity : 0)));
const maxLabel = (tl: Timeline, beatId: string) => Math.max(0, ...frames(tl).map((f) => f.labels.find((l) => l.beatId === beatId)?.opacity ?? 0));

describe("buildTimeline", () => {
  it("is 52 s with no summit moment", () => expect(build({ summitMoment: false }).totalS).toBe(52));
  it("adds the summit moment by default", () => expect(build().totalS).toBe(56));
  it("adds the opening", () => { expect(build({ opening: "space", summitMoment: false }).totalS).toBe(56); expect(build({ opening: "region", summitMoment: false }).totalS).toBe(53); });
  it("adds 1.6 s for each photo after the first", () => { expect(build({ summitMoment: false }, [mk(0.3, ["a"])]).totalS).toBe(52); expect(build({ summitMoment: false }, [mk(0.3, ["a", "b", "c"])]).totalS).toBeCloseTo(55.2); });
  it("starts on the title and ends at the top", () => { const tl = build(); expect(tl.frame(0).phase).toBe("title"); expect(tl.frame(0).titleOpacity).toBe(1); expect(tl.frame(tl.totalS - 6.01).progress).toBe(1); });
  it("is a pure function of time", () => { const tl = build({ story: "alpine-start" }, [mk(0.3, ["a", "b"])]); const a = tl.frame(20); tl.frame(35); tl.frame(3); expect(tl.frame(20)).toEqual(a); });
  it("never runs backwards during the climb", () => { const tl = build({}, [mk(0.3, ["a", "b", "c"])]); let last = 0; for (let s = 6; s < tl.totalS - 10; s += 0.25) { const p = tl.frame(s).progress; expect(p).toBeGreaterThanOrEqual(last); last = p; } });
  it("holds the climb while photos step", () => { const tl = build({ summitMoment: false }, [mk(0.3, ["a", "b", "c"])]); const b = tl.beats.find((x) => x.kind === "photo")!; const seen = new Set<number>(); let held = 0, prev = -1; for (let s = b.t; s < b.t + 8; s += 0.1) { const f = tl.frame(s); if (f.card) seen.add(f.card.index); if (f.progress === prev) held++; prev = f.progress; } expect([...seen].sort()).toEqual([0, 1, 2]); expect(held).toBeGreaterThan(25); });
  it("is night at the start of an alpine start and day at the end", () => { const tl = build({ story: "alpine-start" }); expect(tl.frame(7).tod).toBeLessThan(0.2); expect(tl.frame(tl.totalS).tod).toBe(1); expect(tl.frame(7).lamps.length).toBe(10); });
  it("has no lamps and no night for a day story", () => { const tl = build({ story: "day" }); expect(tl.frame(20).tod).toBe(1); expect(tl.frame(20).lamps).toEqual([]); expect(tl.beats.some((b) => b.text === "Headlamps on")).toBe(false); });
  it("defaults to day when no story was chosen", () => expect(build().frame(20).tod).toBe(1)); // nothing shown that nobody chose
  it("follows the real sun when the day is known", () => { const tl = build({ date: "2026-07-14", startClock: "01:00", summitClock: "07:05", utcOffsetMin: -360 }); expect(tl.frame(7).tod).toBe(0); expect(tl.frame(7).sunAzimuthDeg).not.toBeNull(); expect(tl.frame(6).hud.clock).toBe("1:00 AM"); expect(tl.frame(tl.totalS - 11).tod).toBeGreaterThan(0.7); });
  // I2: one guess for the whole reel, from where the route starts; the head crossing 112.5° W must not move the sun an hour.
  it("keeps one time zone for the whole reel, the one the Studio shows", () => {
    const west = [Array.from({ length: 101 }, (_, i) => ({ lat: 40, lng: -112.4 - i * 0.002, ele: 2000 + i * 10 }))];
    const t2 = buildTrack(west, "to-high-point")!;
    const cfg: ReelConfig = { date: "2026-07-14", startClock: "06:00", summitClock: "12:00" };
    const tl = buildTimeline({ track: t2, markers: [], config: cfg });
    const shown = utcOffsetMin(cfg, west.flat()[0].lng); // what the Look panel shows
    expect(shown).toBe(-420);
    let checked = 0;
    for (let s = 0; s <= tl.totalS; s += 0.5) {
      const f = tl.frame(s);
      if (f.phase !== "climb") continue;
      const p = f.hud.walkedM / t2.totalM;
      const at = new Date(Date.UTC(2026, 6, 14) + (minutesAt(cfg, p)! - shown) * 60000);
      expect(f.sunAzimuthDeg!, `t=${s} lng=${f.head.lng.toFixed(3)}`).toBeCloseTo((sunPosition(at, f.head.lat, f.head.lng).azimuth * 180) / Math.PI, 3);
      checked++;
    }
    expect(checked).toBeGreaterThan(50);
  });
  it("names the closing phase Sunrise only for the Alpine start story", () => {
    const last = (cfg: ReelConfig) => build(cfg).phases.at(-1)!.label;
    expect(last({ story: "alpine-start" })).toBe("Sunrise");
    expect(last({ story: "day" })).toBe("Ending"); expect(last({})).toBe("Ending");
    expect(last({ story: "alpine-start", date: "2026-07-14", startClock: "11:00", summitClock: "15:00", utcOffsetMin: -360 })).toBe("Ending"); // the real day decides, not the story
  });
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
        // Counted only where the photo is fully shown: a card on screen at opacity 0 shows nothing.
        if (c.opacity >= 0.999) seen.set(url, (seen.get(url) ?? 0) + 1);
        if (order.at(-1) !== c.photos.join()) order.push(c.photos.join());
      }
      for (const m of markers) for (const url of m.photos!) expect(seen.get(url) ?? 0, url).toBeGreaterThanOrEqual(10);
      expect(order).toEqual(markers.map((m) => m.photos!.join())); // each card once, in beat order
    };
    watch([mk(0.3, ["a", "b", "c"]), mk(0.3, ["d", "e"]), mk(0.303, ["f", "g"])]);
    watch([mk(0.5, ["h", "i"]), mk(0.5, ["j", "k", "l"])]);
    watch([mk(0.97, ["m", "n"]), mk(0.98, ["o"])]);
  });
  it("accepts markers at the very start and the very top", () => {
    const tl = build({}, [mk(0, ["a", "b"]), mk(1, ["c", "d"], { poiType: "summit" })]); expect(Number.isFinite(tl.totalS)).toBe(true); expect(tl.frame(tl.totalS - 8).phase).toBe("summit"); expect(tl.frame(tl.totalS - 8).card?.photos).toEqual(["c", "d"]);
    // Not a Summit marker: its photos stay climb cards, and its label, caption and every photo are fully shown.
    for (const summitMoment of [true, false]) {
      const plain = build({ summitMoment }, [mk(0, ["a", "b"], { caption: "Trailhead" }), mk(1, ["c", "d"], { caption: "On top" })]);
      expect(fullS(plain, "a"), `a, summit ${summitMoment}`).toBeGreaterThanOrEqual(1); expect(fullS(plain, "b")).toBeGreaterThanOrEqual(1);
      expect(fullS(plain, "c"), `c, summit ${summitMoment}`).toBeGreaterThanOrEqual(1); expect(fullS(plain, "d")).toBeGreaterThanOrEqual(1);
      expect(maxCaption(plain, "Trailhead")).toBe(1); expect(maxCaption(plain, "On top")).toBe(1);
      expect(maxLabel(plain, "m0-label")).toBe(1); expect(maxLabel(plain, "m1-label")).toBe(1);
    }
  });
  // I1: photo markers within a few metres of the top (an auto-placed summit photo) must show, not just stop the reel.
  it("shows every photo and the caption of a plain marker at or just below the top, with the summit moment on or off", () => {
    for (const summitMoment of [true, false]) for (const p of [0.99, 0.999, 1]) for (const photos of [["a"], ["a", "b"], ["a", "b", "c"]]) {
      const tl = build({ summitMoment }, [mk(p, photos, { caption: "Top note" })]), at = `p ${p}, ${photos.length} photos, summit ${summitMoment}`;
      for (const url of photos) expect(fullS(tl, url), `${url} at ${at}`).toBeGreaterThanOrEqual(1);
      expect(maxCaption(tl, "Top note"), at).toBe(1);
      expect(maxLabel(tl, "m0-label"), at).toBe(1);
    }
  });
  it("flags a long reel", () => expect(build({}, Array.from({ length: 4 }, (_, i) => mk(0.2 + i * 0.15, ["1", "2", "3", "4", "5", "6", "7", "8"]))).totalS).toBeGreaterThan(LONG_REEL_S));

  it("hands a climb card reaching the top over to the summit card without a cut, and never brings it back", () => {
    const tl = build({}, [mk(0.95, ["x"]), mk(1, ["s1"], { poiType: "summit" })]);
    const shown: string[] = [];
    let prev = 0;
    for (let s = 0; s <= tl.totalS; s += 1 / 30) {
      const c = tl.frame(s).card, o = c?.opacity ?? 0;
      expect(Math.abs(o - prev), `t=${s.toFixed(2)}`).toBeLessThan(0.12);
      prev = o;
      if (c && shown.at(-1) !== c.photos.join()) shown.push(c.photos.join());
    }
    expect(shown).toEqual(["x", "s1"]);
  });

  it("has no jumps at any phase start or hold edge", () => {
    const full = buildTrack(rampRoute(), "full")!;
    const reels: [string, Timeline][] = [
      ["real day, photos near the top, summit photos", build({ date: "2026-07-14", startClock: "01:00", summitClock: "07:05", utcOffsetMin: -360 }, [mk(0.5, ["a", "b", "c"]), mk(0.5, ["d", "e"]), mk(0.94, ["x", "y"]), mk(1, ["s1", "s2", "s3"], { poiType: "summit" })])],
      ["alpine start with an opening", build({ story: "alpine-start", opening: "space" }, [mk(0.3, ["a", "b"]), mk(0.32, ["c"]), mk(0.98, ["z"])])],
      ["full span", buildTimeline({ track: full, markers: [mk(0.6, ["a", "b"])], config: { span: "full" } })],
      // Plain markers at and just below the top: cards and captions that fade in by time, into the summit and the outro.
      ["plain markers at the top, summit moment", build({ autoBeats: false }, [mk(0, ["s"], { caption: "Start" }), mk(0.999, ["a", "b"], { caption: "Near" }), mk(1, ["c"], { caption: "Top" })])],
      ["plain markers at the top, no summit moment", build({ autoBeats: false, summitMoment: false }, [mk(0.99, ["a"], { caption: "Near" }), mk(1, ["b", "c"])])],
    ];
    // Largest honest change in 1/30 s, from the fastest legitimate motion (eased blends peak at 2× their mean rate):
    // progress — the descent retracts the whole line in 3 s (≤ 0.023); position — the descent's ~5 km move (≤ 0.002°);
    // bearing — the outro's ~100° turn over 6 s, the summit's 90° over 4 s (≤ 1.6°); pitch — the opening's 71° over 4 s (≤ 1.2°);
    // fit share — the descent's 0→1 over 3 s (≤ 0.023); zoom (800 px tall) — the opening's ~10 levels over 4 s (≤ 0.18);
    // tod — the descent's 0..1 over 3 s (≤ 0.023); sun azimuth — the descent's swing of ≤ 180° over 3 s (≤ 4°);
    // card opacity — a 0.01-progress fade at the fastest pace, or a 0.4 s fade (≤ 0.1);
    // caption opacity (one caption on screen at a time here) — a 0.3 s fade in, a 0.012-progress fade out (≤ 0.12).
    const tol = { progress: 0.03, pos: 0.005, bearing: 3, pitch: 2, share: 0.03, zoom: 0.25, tod: 0.03, az: 5, card: 0.12, caption: 0.15 };
    const zoomOf = (c: ReelCamera) => (c.fitM === undefined ? c.zoom! : (c.zoom ?? fitZoom(c.fitM, c.lat, 800)) * (1 - (c.fitShare ?? 1)) + fitZoom(c.fitM, c.lat, 800) * (c.fitShare ?? 1));
    const ang = (a: number, b: number) => Math.abs(((((b - a) % 360) + 540) % 360) - 180);
    const jumps = (name: string, a: ReelFrame, b: ReelFrame) => ({
      progress: Math.abs(a.progress - b.progress) > tol.progress,
      pos: Math.abs(a.camera.lng - b.camera.lng) > tol.pos || Math.abs(a.camera.lat - b.camera.lat) > tol.pos,
      bearing: ang(a.camera.bearing, b.camera.bearing) > tol.bearing, pitch: Math.abs(a.camera.pitch - b.camera.pitch) > tol.pitch,
      share: Math.abs((a.camera.fitShare ?? 0) - (b.camera.fitShare ?? 0)) > tol.share, zoom: Math.abs(zoomOf(a.camera) - zoomOf(b.camera)) > tol.zoom,
      tod: Math.abs(a.tod - b.tod) > tol.tod,
      az: (a.sunAzimuthDeg === null) !== (b.sunAzimuthDeg === null) || (a.sunAzimuthDeg !== null && ang(a.sunAzimuthDeg, b.sunAzimuthDeg!) > tol.az),
      card: Math.abs((a.card?.opacity ?? 0) - (b.card?.opacity ?? 0)) > tol.card,
      caption: name.startsWith("plain") && Math.abs((a.caption?.opacity ?? 0) - (b.caption?.opacity ?? 0)) > tol.caption,
    });
    for (const [name, tl] of reels) {
      // Phase starts explicitly, then every instant at 1/30 s, which crosses every hold edge.
      const edges = tl.phases.map((ph) => ph.t).filter((t) => t > 0);
      const instants = [...edges.map((b) => [b - 1 / 60, b + 1 / 60]), ...Array.from({ length: Math.ceil(tl.totalS * 30) }, (_, i) => [i / 30, (i + 1) / 30])];
      for (const [a, b] of instants) {
        const bad = Object.entries(jumps(name, tl.frame(a), tl.frame(b))).filter(([, v]) => v).map(([k]) => k);
        expect(bad, `${name} between ${a.toFixed(3)} and ${b.toFixed(3)}`).toEqual([]);
      }
    }
  });

  it("keeps a safety-critical marker's caption unverified", () => {
    const captionOf = (poiType: TripMarker["poiType"]) => {
      const tl = build({ autoBeats: false }, [mk(0.5, [], { poiType, caption: "Two bolts" })]);
      const b = tl.beats.find((x) => x.kind === "caption")!;
      return tl.frame(b.t + 1).caption;
    };
    const rappel = captionOf("rappel"), camp = captionOf("camp");
    expect(rappel).toMatchObject({ text: "Two bolts", unverified: true });
    expect(camp?.text).toBe("Two bolts");
    expect(camp).not.toHaveProperty("unverified");
  });

  it("keeps a safety-critical marker's photo card unverified", () => {
    const cardOf = (poiType: TripMarker["poiType"]) => {
      const tl = build({ autoBeats: false, summitMoment: false }, [mk(0.5, ["a", "b"], { poiType })]);
      const b = tl.beats.find((x) => x.kind === "photo")!;
      return tl.frame(b.t + 1).card;
    };
    for (const critical of ["rappel", "anchor", "crack", "meetup"] as const) expect(cardOf(critical), critical).toMatchObject({ photos: ["a", "b"], unverified: true });
    expect(cardOf("camp")).not.toHaveProperty("unverified");
  });

  it("adds empty placeholder cards only when no marker has photos", () => {
    const photos = (markers: TripMarker[]) => buildTimeline({ track, markers, config: {}, placeholderCards: true }).beats.filter((b) => b.kind === "photo").map((b) => b.photos);
    expect(photos([])).toEqual([[], []]);
    expect(photos([mk(0.3, ["a"])])).toEqual([["a"]]);
  });
  it("fits the title to an out-and-back's extent, never to nothing", () => {
    const loop = buildTrack(outAndBackRoute(), "full")!;
    const hero = buildTimeline({ track: loop, markers: [], config: { span: "full" } }).frame(1).camera;
    expect(hero.fitM).toBeCloseTo(10000, -2); // the far end of the ramp, 10 km from the start
    expect(Number.isFinite(fitZoom(hero.fitM!, hero.lat, 800))).toBe(true);
  });
  it("gives only finite numbers at any t, even nonsense", () => {
    const numbers = (v: unknown): number[] => (typeof v === "number" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(numbers) : []);
    const loop = buildTrack(outAndBackRoute(), "full")!;
    const reels = [build(), build({ story: "alpine-start", opening: "space" }, [mk(0.3, ["a", "b"]), mk(1, ["c"], { caption: "Top" })]),
      build({ date: "2026-07-14", startClock: "01:00", summitClock: "07:05" }), buildTimeline({ track: loop, markers: [mk(0.2, ["a"])], config: { span: "full" } })];
    for (const tl of reels) for (const t of [NaN, Infinity, -Infinity, -5, 1e9]) {
      const f = tl.frame(t);
      for (const n of numbers(f)) expect(Number.isFinite(n), `t=${t}`).toBe(true);
      if (f.camera.fitM !== undefined) expect(Number.isFinite(fitZoom(f.camera.fitM, f.camera.lat, 800)), `fit at t=${t}`).toBe(true);
    }
    expect(build().frame(NaN)).toEqual(build().frame(0));
  });
  it("has no summit on a full traverse", () => {
    const full = buildTrack(rampRoute(), "full")!;
    const tl = buildTimeline({ track: full, markers: [], config: { span: "full" } });
    expect(tl.totalS).toBe(52);
    for (let s = 0; s <= tl.totalS; s += 0.1) expect(tl.frame(s).phase).not.toBe("summit");
  });
});
