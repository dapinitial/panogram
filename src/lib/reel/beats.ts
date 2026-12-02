import type { TripMarker } from "../db";
import { distanceM } from "../geo";
import { tripPoi } from "../trip-poi";
import { crossings, gainShareAtHalf, nearestOnTrack, steepest, type Track } from "./track";
import { REEL_DEFAULTS, type ReelConfig } from "./types";

export type BeatKind = "milestone" | "label" | "landmark" | "caption" | "photo";
export type Beat = {
  id: string; kind: BeatKind; p: number; // p is 1 for landmarks (they have no place on the route)
  text: string; auto: boolean;
  markerIndex?: number; photos?: string[]; unverified?: boolean; lat?: number; lng?: number;
};

/** A marker this close to the route is on it; farther away it is a landmark seen from it. */
export const ON_ROUTE_M = 150;
/** An automatic caption this near (in progress) to a marker's own caption is dropped: the author's words win. */
const CAPTION_CLASH_P = 0.075;

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export function milestoneText(eleM: number, units: "imperial" | "metric" | "both"): string {
  const m = `${fmt(eleM)} M`, ft = `${fmt(eleM * 3.28084)} FT`;
  return units === "metric" ? m : units === "imperial" ? ft : `${m} · ${ft}`;
}

/** Beats that come from the markers the editor placed. Ids come from the marker index, so they survive rebuilds. */
function markerBeats(track: Track, markers: TripMarker[]): Beat[] {
  const out: Beat[] = [];
  markers.forEach((m, i) => {
    const poi = tripPoi(m.poiType);
    // Trimmed, so a label or caption of only spaces reads as empty rather than blank.
    const text = m.label?.trim() || poi.label;
    const note = m.caption?.trim();
    // Safety rail (protocol 9): anything life-adjacent is flagged unverified wherever it shows up.
    const unverified = poi.safetyCritical || undefined;
    const { p, distM } = nearestOnTrack(track, m.lat, m.lng);
    if (distM > ON_ROUTE_M) {
      // Off the route: a landmark. Its caption and photos have no moment to belong to, so they are ignored.
      out.push({ id: `m${i}-landmark`, kind: "landmark", p: 1, text, auto: false, markerIndex: i, unverified, lat: m.lat, lng: m.lng });
      return;
    }
    out.push({ id: `m${i}-label`, kind: "label", p, text, auto: false, markerIndex: i, unverified, lat: m.lat, lng: m.lng });
    if (note) out.push({ id: `m${i}-caption`, kind: "caption", p, text: note, auto: false, markerIndex: i, unverified });
    if (m.photos?.length) out.push({ id: `m${i}-photo`, kind: "photo", p, text, auto: false, markerIndex: i, photos: m.photos, unverified });
  });
  return out;
}

/** Milestones and captions the track itself proves. Each is only made when its fact is known. */
function autoBeats(track: Track, markers: TripMarker[], cfg: ReelConfig, opts: { nightStart: boolean; firstLightP: number | null }): Beat[] {
  const units = cfg.units ?? REEL_DEFAULTS.units;
  const span = cfg.span ?? REEL_DEFAULTS.span;
  const headlamps = cfg.headlamps ?? REEL_DEFAULTS.headlamps;
  const out: Beat[] = crossings(track).map((c) => ({
    id: `auto-milestone-${c.eleM}`, kind: "milestone", p: c.p, text: milestoneText(c.eleM, units), auto: true, lat: c.lat, lng: c.lng,
  }));
  const caption = (key: string, p: number, text: string) => out.push({ id: `auto-${key}`, kind: "caption", p, text, auto: true });

  if (opts.nightStart && headlamps) caption("headlamps", 0.01, "Headlamps on");
  // Only claim what the track proves: a flat or elevation-less route has no share of climb and no steepest stretch.
  const share = gainShareAtHalf(track);
  if (span !== "full" && Number.isFinite(share) && share >= 0 && share <= 1) caption("halfway", 0.5, `Halfway by distance · ${Math.round(share * 100)}% of the climb done`);
  const steep = steepest(track);
  if (steep.grade > 0) caption("steepest", steep.p, `Steepest stretch · ${Math.round(steep.grade * 100)}% grade`);
  if (opts.firstLightP !== null) caption("first-light", opts.firstLightP, "First light");

  // "Summit" is a claim someone must have made: a Summit marker at the route's top. Otherwise the honest word is "High point".
  let topIdx = 0;
  track.points.forEach((pt, i) => { if (pt.eleM > track.points[topIdx].eleM) topIdx = i; });
  const top = track.points[topIdx];
  const marked = markers.some((m) => m.poiType === "summit" && distanceM(m.lat, m.lng, top.lat, top.lng) <= ON_ROUTE_M);
  // To the high point the top is the end of the film; on a full traverse it may be mid-route, so it speaks where it is.
  caption("top", span === "full" ? Math.min(0.985, track.cumM[topIdx] / track.totalM) : 0.985, marked ? "Summit" : "High point");
  return out;
}

/** The ordered story: markers' beats first, then automatic ones. Stable sort keeps label, caption, photo and marker order at equal p. */
export function buildBeats(track: Track, markers: TripMarker[], cfg: ReelConfig, opts: { nightStart: boolean; firstLightP: number | null }): Beat[] {
  const fromMarkers = markerBeats(track, markers);
  const own = fromMarkers.filter((b) => b.kind === "caption");
  const auto = (cfg.autoBeats ?? REEL_DEFAULTS.autoBeats) ? autoBeats(track, markers, cfg, opts) : [];
  const kept = auto.filter((b) => b.kind !== "caption" || !own.some((c) => Math.abs(c.p - b.p) < CAPTION_CLASH_P));
  return [...fromMarkers, ...kept].sort((a, b) => a.p - b.p);
}

// A marker's own moment: where its name or caption shows. Its photo card is not it (a card
// that queued behind another shows later than the marker's place on the route).
const MARKER_MOMENT: BeatKind[] = ["label", "caption", "landmark", "photo"];

/** The beat that stands for marker `i` on the timeline, or undefined when it has none. */
export function markerBeat<B extends Beat>(beats: B[], i: number): B | undefined {
  const own = beats.filter((b) => b.markerIndex === i);
  for (const k of MARKER_MOMENT) { const b = own.find((x) => x.kind === k); if (b) return b; }
  return undefined;
}
