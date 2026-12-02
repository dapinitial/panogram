// Where an added photo goes: onto the marker it was taken at, onto a new marker on the
// route where it was taken, or into the Unplaced tray for the editor to place by hand.
// Pure: no map, DOM or storage. The position comes from the ORIGINAL file's EXIF, read in
// the browser before the resized (EXIF-free) copy is kept, or is the playhead's place on the
// route (here.ts); only lat and lng reach here.
import type { MapRoutePoint, TripMarker } from "../db";
import { distanceM } from "../geo";
import { nearestOnTrack, pointAt, type Track } from "./track";
import { MAX_PHOTOS_PER_MARKER } from "./types";

export type GeoPhoto = { url: string; lat?: number; lng?: number };

/** A photo farther than this from the route was not taken on it. */
const ON_ROUTE_M = 150;
/** A photo this close to a marker belongs to it (photos taken together end up on one marker). */
const JOIN_M = 100;

/**
 * The route as tracks for placing photos, one per segment: a gap between two recorded segments
 * (a drive, a lift, a lost signal) is not a line anyone walked, so a photo beside that gap is not
 * on the route. Not the reel's buildTrack: that one needs elevation and may stop at the high point,
 * but a photo on the way down is still on the route. Empty when there is no line to measure against.
 */
export function placementTracks(route: MapRoutePoint[][]): Track[] {
  const out: Track[] = [];
  for (const seg of route) {
    const points = seg.map((p) => ({ lat: p.lat, lng: p.lng, eleM: p.ele ?? 0 }));
    if (points.length < 2) continue;
    const cumM = [0];
    for (let i = 1; i < points.length; i++) cumM[i] = cumM[i - 1] + distanceM(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
    const totalM = cumM[cumM.length - 1];
    if (totalM < 1) continue;
    const eles = points.map((p) => p.eleM);
    out.push({ points, cumM, totalM, startEleM: points[0].eleM, topEleM: Math.max(...eles) });
  }
  return out;
}

/** The nearest point on any of the tracks to a position. */
export function nearestOnAny(tracks: Track[], lat: number, lng: number): { track: Track; p: number; distM: number } | null {
  let best: { track: Track; p: number; distM: number } | null = null;
  for (const track of tracks) {
    const n = nearestOnTrack(track, lat, lng);
    if (!best || n.distM < best.distM) best = { track, ...n };
  }
  return best;
}

/**
 * Place photos in order. A photo within 150 m of the route joins the nearest marker within 100 m of
 * it (markers this call created included); otherwise it makes a `{ label: "Photo", poiType: "other" }`
 * marker at the nearest point on the route (any of its segments). No position (or half of one), or off the route: unplaced.
 * A marker that already holds MAX_PHOTOS_PER_MARKER sends the photo to unplaced rather than
 * starting a second marker beside it (those are also listed in `full`, so the editor can be told
 * why). Existing markers are never moved, renamed or retyped, and the inputs are not mutated.
 */
export function placePhotos(tracks: Track[], markers: TripMarker[], photos: GeoPhoto[]): { markers: TripMarker[]; unplaced: string[]; full: string[] } {
  const out = markers.slice(); // rows are copied only when a photo lands on them
  const unplaced: string[] = [], full: string[] = [];
  for (const ph of photos) {
    const { lat, lng } = ph;
    if (lat === undefined || lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng)) { unplaced.push(ph.url); continue; }
    const near = nearestOnAny(tracks, lat, lng);
    if (!near || near.distM > ON_ROUTE_M) { unplaced.push(ph.url); continue; }
    let best = -1, bestM = JOIN_M;
    out.forEach((m, i) => { const d = distanceM(lat, lng, m.lat, m.lng); if (d <= bestM) { best = i; bestM = d; } });
    if (best < 0) {
      const at = pointAt(near.track, near.p * near.track.totalM);
      out.push({ lat: at.lat, lng: at.lng, label: "Photo", poiType: "other", photos: [ph.url] });
    } else if ((out[best].photos?.length ?? 0) >= MAX_PHOTOS_PER_MARKER) {
      unplaced.push(ph.url); full.push(ph.url);
    } else {
      out[best] = { ...out[best], photos: [...(out[best].photos ?? []), ph.url] };
    }
  }
  return { markers: out, unplaced, full };
}
