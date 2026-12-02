import type { MapRoutePoint } from "../db";
import { bearingBetween, distanceM } from "../geo";

export type TrackPoint = { lat: number; lng: number; eleM: number };
export type Track = { points: TrackPoint[]; cumM: number[]; totalM: number; startEleM: number; topEleM: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const angDelta = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

/** Join the segments, fill gaps in elevation, optionally stop at the highest point. Null when there is no climb to show. */
export function buildTrack(route: MapRoutePoint[][], span: "to-high-point" | "full"): Track | null {
  const flat = route.flat();
  const firstKnown = flat.find((p) => p.ele !== null);
  if (!firstKnown) return null;
  // A missing elevation takes the point before it (leading gaps take the first known one).
  let last = firstKnown.ele as number;
  let points: TrackPoint[] = flat.map((p) => {
    if (p.ele !== null) last = p.ele;
    return { lat: p.lat, lng: p.lng, eleM: last };
  });
  if (span === "to-high-point") {
    let hi = 0;
    for (let i = 1; i < points.length; i++) if (points[i].eleM > points[hi].eleM) hi = i;
    points = points.slice(0, hi + 1);
  }
  if (points.length < 2) return null;
  const cumM = [0];
  for (let i = 1; i < points.length; i++) {
    cumM[i] = cumM[i - 1] + distanceM(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
  }
  const startEleM = points[0].eleM;
  const topEleM = Math.max(...points.map((p) => p.eleM));
  const totalM = cumM[cumM.length - 1];
  // Under a metre there is no route to speak of, and progress (d / totalM) would be NaN.
  if (topEleM - startEleM < 1 || totalM < 1) return null;
  return { points, cumM, totalM, startEleM, topEleM };
}

/** Position at a distance along the track, clamped to its ends, straight between points. */
export function pointAt(track: Track, distM: number): TrackPoint {
  const { points, cumM, totalM } = track;
  if (distM >= totalM) return { ...points[points.length - 1] }; // the true last point, even if the end repeats
  const d = Math.max(distM, 0);
  // Binary search: the first segment end at or past d. Called every frame, so not a linear scan.
  let lo = 1, hi = cumM.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cumM[mid] < d) lo = mid + 1; else hi = mid;
  }
  const i = lo;
  const a = points[i - 1], b = points[i];
  const k = clamp((d - cumM[i - 1]) / (cumM[i] - cumM[i - 1] || 1), 0, 1);
  return { lat: lerp(a.lat, b.lat, k), lng: lerp(a.lng, b.lng, k), eleM: lerp(a.eleM, b.eleM, k) };
}

/** Average grade over a window centred on the distance, as an angle in degrees. */
export function slopeDegAt(track: Track, distM: number, windowM = 120): number {
  const a = clamp(distM - windowM / 2, 0, track.totalM);
  const b = clamp(distM + windowM / 2, 0, track.totalM);
  if (b - a <= 0) return 0;
  return (Math.atan((pointAt(track, b).eleM - pointAt(track, a).eleM) / (b - a)) * 180) / Math.PI;
}

/** Where the track first rises through each 500 m line (the spike's bounds: 150 m above the start, 100 m below the top). */
export function crossings(track: Track, stepM = 500): { p: number; eleM: number; lat: number; lng: number }[] {
  const out: { p: number; eleM: number; lat: number; lng: number }[] = [];
  const { points, cumM, totalM } = track;
  for (let m = Math.ceil((track.startEleM + 150) / stepM) * stepM; m < track.topEleM - 100; m += stepM) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1].eleM, b = points[i].eleM;
      if (a < m && b >= m) {
        const d = cumM[i - 1] + ((m - a) / (b - a || 1)) * (cumM[i] - cumM[i - 1]);
        const pt = pointAt(track, d);
        out.push({ p: d / totalM, eleM: m, lat: pt.lat, lng: pt.lng });
        break;
      }
    }
  }
  return out;
}

/**
 * The steepest stretch of the given length (rise over run), scanned every 50 m.
 * A scan, not a lookup: compute it once per track, never per frame.
 * A track shorter than the window is measured whole.
 */
export function steepest(track: Track, windowM = 400): { p: number; grade: number } {
  const w = Math.min(windowM, track.totalM);
  let p = 0, grade = 0;
  for (let d = 0; d + w <= track.totalM; d += 50) {
    const g = (pointAt(track, d + w).eleM - pointAt(track, d).eleM) / w;
    if (g > grade) { grade = g; p = d / track.totalM; }
  }
  return { p, grade };
}

/** How much of the climb is already done when half the distance is walked. */
export function gainShareAtHalf(track: Track): number {
  return (pointAt(track, track.totalM / 2).eleM - track.startEleM) / (track.topEleM - track.startEleM);
}

/** Project a spot onto the track (local flat maths per segment). p is the share of the total distance. */
export function nearestOnTrack(track: Track, lat: number, lng: number): { p: number; distM: number } {
  const { points, cumM, totalM } = track;
  let best = { p: 0, distM: Infinity };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const kx = Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180) * 111320, ky = 111320;
    const bx = (b.lng - a.lng) * kx, by = (b.lat - a.lat) * ky;
    const px = (lng - a.lng) * kx, py = (lat - a.lat) * ky;
    const len2 = bx * bx + by * by;
    const k = len2 ? clamp((px * bx + py * by) / len2, 0, 1) : 0;
    const d = Math.hypot(px - bx * k, py - by * k);
    if (d < best.distM) best = { p: (cumM[i - 1] + k * (cumM[i] - cumM[i - 1])) / totalM, distM: d };
  }
  return best;
}

const HEADING_STEPS = 400;
const headingTables = new WeakMap<Track, number[]>();

/** Camera heading by progress: faces the summit for most of the climb, swings onto the trail near the top. */
function headingTable(track: Track): number[] {
  const N = HEADING_STEPS, { totalM } = track;
  const top = pointAt(track, totalM);
  const bear: number[] = [];
  for (let i = 0; i <= N; i++) {
    const d = (i / N) * totalM, pos = pointAt(track, d), ahead = pointAt(track, d + Math.max(120, totalM * 0.06));
    const toTop = bearingBetween(pos.lat, pos.lng, top.lat, top.lng);
    const trail = bearingBetween(pos.lat, pos.lng, ahead.lat, ahead.lng);
    const w = i >= N ? 1 : clamp((i / N - 0.8) / 0.15, 0, 1);
    const b = toTop + angDelta(toTop, trail) * w;
    bear[i] = i ? bear[i - 1] + angDelta(bear[i - 1], b) : b; // unwrapped, so it never spins the long way round
  }
  bear[N] = bear[N - 1];
  for (let pass = 0; pass < 3; pass++) {
    const src = bear.slice(), r = 14;
    for (let i = 0; i <= N; i++) {
      let s = 0, n = 0;
      for (let j = Math.max(0, i - r); j <= Math.min(N, i + r); j++) { s += src[j]; n++; }
      bear[i] = s / n;
    }
  }
  return bear;
}

/** Heading in degrees (unwrapped, may leave 0..360) at progress p. Deterministic, so scrubbing is safe. */
export function headingAt(track: Track, p: number): number {
  let bear = headingTables.get(track);
  if (!bear) headingTables.set(track, (bear = headingTable(track)));
  const x = clamp(p, 0, 1) * HEADING_STEPS, i = Math.min(HEADING_STEPS - 1, Math.floor(x));
  return lerp(bear[i], bear[i + 1], x - i);
}
