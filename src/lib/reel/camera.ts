// The reel's camera poses, ported from the night-climb spike (heroPose, climbPose, mix).
// Pure: the one thing that needs the screen (the title's fit-to-span zoom) is left to
// the renderer through `fitM`, sized with fitZoom below.
import { bearingBetween, distanceM } from "../geo";
import { headingAt, pointAt, type Track } from "./track";
import type { ReelCamera } from "./types";

const lerp = (a: number, b: number, t: number) => a * (1 - t) + b * t;
const angDelta = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

/** The zoom that shows a ground span of fitM metres the way the spike's title framed it (42% of it across 30% of the height). */
export function fitZoom(fitM: number, lat: number, heightPx: number): number {
  const mpp = (fitM * 0.42) / (0.3 * heightPx);
  return Math.log2((78271.5 * Math.cos((lat * Math.PI) / 180)) / mpp);
}

/** The narrowest an overlay column gets in a wide frame (globals.css, `.reel-col`), so type stays readable at short heights. */
export const COLUMN_MIN_PX = 380;

/**
 * The width of the overlay's columns (globals.css, `.reel-col`): a 9:16 frame of the frame's
 * height, at least COLUMN_MIN_PX, never wider than the frame. At 9:16 and narrower it is the
 * whole frame, whatever the frame's size.
 */
export function columnWidth(widthPx: number, heightPx: number): number {
  if (!(widthPx > 0 && heightPx > 0)) return 0;
  return Math.min(widthPx, Math.max((heightPx * 9) / 16, COLUMN_MIN_PX));
}

/**
 * Left padding for the camera in a wide frame, in px. Mapbox puts the head at the centre of
 * the padded view, (width + pad) / 2. The title, HUD and caption fill the left column, so the
 * pad grows with the spare width (none at 9:16 and narrower) up to the column's width, which
 * puts the head in the middle of the open part. Never so much that the head leaves the frame:
 * at least half a column is left to its right. Under 2 px is none: a 9:16 frame measured in
 * whole pixels must not shift.
 */
export function leftPad(widthPx: number, heightPx: number): number {
  const col = columnWidth(widthPx, heightPx);
  const pad = Math.min(col, Math.max(0, widthPx - col));
  return pad < 2 ? 0 : pad;
}

/** The map's padding for a pose in a frame: its share of the height on top, its share of the column's leftPad (all, unset). */
export function framePadding(cam: ReelCamera, widthPx: number, heightPx: number) {
  return { top: heightPx * cam.padTop, bottom: 0, left: leftPad(widthPx, heightPx) * (cam.padLeft ?? 1), right: 0 };
}

/**
 * The title shot: high over the middle of the route, looking from the start towards the top.
 * It fits the track's reach from the start (its farthest point), not the start-to-end distance,
 * which is nothing on an out-and-back; at least a metre, so the zoom is always a number.
 */
export function heroPose(track: Track): ReelCamera {
  const start = track.points[0], top = pointAt(track, track.totalM), mid = pointAt(track, track.totalM * 0.55);
  const reachM = track.points.reduce((m, q) => Math.max(m, distanceM(start.lat, start.lng, q.lat, q.lng)), 1);
  return {
    lng: mid.lng, lat: mid.lat, bearing: bearingBetween(start.lat, start.lng, top.lat, top.lng) - 12,
    pitch: 71, padTop: 0.46, fitM: reachM, fitShare: 1,
  };
}

/** Riding just behind the head of the route, tilting and closing in as it climbs. */
export function climbPose(track: Track, p: number): ReelCamera {
  const pos = pointAt(track, p * track.totalM);
  return { lng: pos.lng, lat: pos.lat, bearing: headingAt(track, p), pitch: lerp(76, 79, p), zoom: lerp(13.7, 14.9, p), padTop: 0.56 };
}

/** The spike's mix: straight blends, bearing the short way round, zoom through fitShare (see ReelCamera). */
export function mixPose(a: ReelCamera, b: ReelCamera, u: number): ReelCamera {
  const share = (c: ReelCamera) => c.fitShare ?? (c.fitM !== undefined ? 1 : 0);
  const zoom = a.zoom !== undefined && b.zoom !== undefined ? lerp(a.zoom, b.zoom, u) : a.zoom ?? b.zoom;
  const fitM = a.fitM ?? b.fitM;
  const out: ReelCamera = {
    lng: lerp(a.lng, b.lng, u), lat: lerp(a.lat, b.lat, u), bearing: a.bearing + angDelta(a.bearing, b.bearing) * u,
    pitch: lerp(a.pitch, b.pitch, u), padTop: lerp(a.padTop, b.padTop, u),
  };
  if (zoom !== undefined) out.zoom = zoom;
  if (fitM !== undefined) { out.fitM = fitM; out.fitShare = lerp(share(a), share(b), u); }
  if (a.padLeft !== undefined || b.padLeft !== undefined) out.padLeft = lerp(a.padLeft ?? 1, b.padLeft ?? 1, u);
  return out;
}

/** The opening: from the chosen altitude, looking straight down, into the title shot. */
export function openingPose(hero: ReelCamera, levelZoom: number, u: number): ReelCamera {
  const from: ReelCamera = { lng: hero.lng, lat: hero.lat, bearing: hero.bearing - 30, pitch: 0, padTop: 0, zoom: levelZoom, fitM: hero.fitM, fitShare: 0 };
  return { ...mixPose(from, hero, u), globeZoom: levelZoom };
}
