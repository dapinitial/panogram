// The fly-by's camera (src/lib/fly-tour.ts) as reel poses, for a trip whose reel config says
// camera "flyby": a steep bird's-eye chase over the head with the bearing along the trail, then
// one slow circle above the top that pulls back to show the massif.
//
// fly-tour.ts smooths its bearing with a running filter (each frame turns 8% of the way to the
// heading), which carries the last frame's bearing into the next. The reel may not carry anything
// between frames (scrubbing and the out-of-order export must see the same picture), so here the
// heading is a table worked out once from the track: the direction a lookahead down the trail, as
// fly-tour.ts reads it, averaged over a window around the head. It is a function of progress alone.
import { pointAt, type Track } from "./track";
import type { ReelCamera } from "./types";

/** fly-tour.ts's numbers, copied rather than imported: that file is the live fly-by and stays as it is. */
export const FLYBY = {
  runZoom: 15.6, defaultPitch: 62, minPitch: 40, maxPitch: 78, bobPitch: 1.4, bobZoom: 0.08,
  summitPitch: 60, summitZoomIn: 0.3, orbitPitchDrop: 13, orbitZoomOut: 2.1,
  // The fly-by settles on the top for 1.1 s, then circles for 11 s; the reel's summit is never shorter.
  settleS: 1.1, orbitS: 11, summitS: 12.1,
  // The head in the middle of the frame, as the fly-by has it (no padding, top or left): measured side by side
  // with the embed's fly-by at 1100 x 540 and 1280 x 720, the same ground scale and the same head position.
  padTop: 0, padLeft: 0,
} as const;

const STEPS = 400;
const DEG = 180 / Math.PI;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a * (1 - t) + b * t; // exact at t = 0 and t = 1
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2); // fly-tour.ts's easeInOut
const angDelta = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;
const unit = (p: number) => (Number.isFinite(p) ? clamp(p) : 0);

/** The trip's bird's-eye angle (the Fly-by view's Look panel, `fly.pitch`), as fly-tour.ts clamps it. */
export function flybyPitch(pitch: number | undefined): number {
  return pitch !== undefined && Number.isFinite(pitch) ? clamp(pitch, FLYBY.minPitch, FLYBY.maxPitch) : FLYBY.defaultPitch;
}

/**
 * The camera's bearing at progress p, in degrees, unwrapped (it may leave 0..360, so a blend never
 * spins the long way round). Continuous in p; a stretch with no direction (repeated points, an exact
 * reversal) keeps the bearing before it.
 */
export function flybyHeading(track: Track): (p: number) => number {
  const total = track.totalM, look = Math.min(total, clamp(total * 0.08, 60, 500)); // fly-tour.ts's lookahead
  const vx: number[] = [], vy: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    // Near the end the lookahead would run off the track, so the last stretch reads the final `look` metres.
    const d = Math.min((i / STEPS) * total, total - look);
    const a = pointAt(track, d), b = pointAt(track, d + look);
    const dx = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) / 2 / DEG)), dy = b.lat - a.lat, n = Math.hypot(dx, dy);
    vx[i] = n > 0 ? dx / n : 0; vy[i] = n > 0 ? dy / n : 0;
  }
  // The average direction over half a lookahead each side of the head stands in for the running filter.
  const r = Math.max(1, Math.round((STEPS * look) / 2 / (total || 1)));
  const raw: (number | null)[] = [];
  for (let i = 0; i <= STEPS; i++) {
    let sx = 0, sy = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(STEPS, i + r); j++) { sx += vx[j]; sy += vy[j]; }
    raw[i] = Math.hypot(sx, sy) > 1e-9 ? Math.atan2(sx, sy) * DEG : null;
  }
  const first = raw.find((b) => b !== null) ?? 0;
  const bear: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const prev = i ? bear[i - 1] : first, b = raw[i] ?? prev;
    bear[i] = prev + angDelta(prev, b); // unwrapped
  }
  return (p: number) => {
    const x = unit(p) * STEPS, i = Math.min(STEPS - 1, Math.floor(x));
    return lerp(bear[i], bear[i + 1], x - i);
  };
}

/**
 * The fly-by's poses for one track. `climb(p)` rides over the head at the trip's angle with the
 * fly-by's gentle bob; `summit(u)` over the summit phase (u 0..1) settles on the top for its first
 * `settle` share, then circles it exactly once from the climb's last bearing, tilting up and pulling
 * back. `summit(0)` is `climb(1)`, so the hand-over has no jump.
 */
export function flybyCamera(track: Track, flyPitch?: number) {
  const heading = flybyHeading(track), pitch = flybyPitch(flyPitch);
  const climb = (pIn: number): ReelCamera => {
    const p = unit(pIn), pos = pointAt(track, p * track.totalM), bob = Math.sin(p * Math.PI * 4);
    return { lng: pos.lng, lat: pos.lat, bearing: heading(p), pitch: pitch + bob * FLYBY.bobPitch, zoom: FLYBY.runZoom + bob * FLYBY.bobZoom, padTop: FLYBY.padTop, padLeft: FLYBY.padLeft };
  };
  const end = climb(1), top = FLYBY.runZoom + FLYBY.summitZoomIn;
  const summit = (uIn: number, settleIn: number = FLYBY.settleS / FLYBY.summitS): ReelCamera => {
    const u = unit(uIn), settle = clamp(settleIn, 0, 0.5);
    if (u < settle) {
      const s = ease(u / settle);
      return { ...end, pitch: lerp(end.pitch, FLYBY.summitPitch, s), zoom: lerp(end.zoom!, top, s) };
    }
    const e = ease(settle < 1 ? (u - settle) / (1 - settle) : 1);
    return { ...end, bearing: end.bearing + 360 * e, pitch: FLYBY.summitPitch - FLYBY.orbitPitchDrop * e, zoom: top - FLYBY.orbitZoomOut * e };
  };
  return { climb, summit };
}
