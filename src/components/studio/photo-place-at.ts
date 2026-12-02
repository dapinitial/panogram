// Moving one photo that is already in the trip (from the Unplaced tray or a marker) to a place:
// "Place here" and a drop on the film or the timeline (the route position the playhead, or the time
// under the pointer, is at: lib/reel/here.ts), and "Place on the map" (the next map click). Pure.
// The photo keeps its address, so its link (Part E) and its file kept on this computer (Part D) go with it.
import type { TripMarker } from "@/lib/db";
import type { Place } from "@/lib/reel/here";
import { addPhotos, removePhoto, trayOf, withReelKey, type PhotoEdit, type PhotoFrom } from "./photo-edit";
import type { Draft } from "./useStudio";

/** A placed photo: the edit, the marker it is on now, and when that is none (it went to Unplaced), why. */
export type Placed = PhotoEdit & { marker: number | null; why: "full" | "off-route" | null };

const urlAt = (d: Draft, from: PhotoFrom) => ("tray" in from ? trayOf(d)[from.tray] : d.markers[from.marker]?.photos?.[from.index]);

/** Take the photo out (an automatic marker it empties goes, as on any move), keeping the trip's links as they were. */
function takeOut(d: Draft, from: PhotoFrom): PhotoEdit | null {
  const r = removePhoto(d, from), links = d.fly.reel?.photoLinks;
  if (!r) return null;
  return { draft: links ? withReelKey(r.draft, "photoLinks", links) : r.draft, removed: r.removed };
}

/**
 * Move one photo to a place on the route: it joins a marker within the join distance, or makes one
 * automatic photo marker exactly there (placePhotos, the same rule as photos added there); a full
 * marker there sends it to Unplaced, as does a place off the route (callers snap "here" onto it, so that
 * is only a trip with no route). Null when there is no such photo.
 */
export function placePhotoAt(d: Draft, from: PhotoFrom, at: Place): Placed | null {
  const url = urlAt(d, from), out = url === undefined ? null : takeOut(d, from);
  if (!out || url === undefined) return null;
  const r = addPhotos(out.draft, [{ url, lat: at.lat, lng: at.lng }]);
  const i = r.draft.markers.findIndex((m) => m.photos?.includes(url));
  return { draft: r.draft, removed: out.removed, marker: r.placed ? i : null, why: r.placed ? null : r.full ? "full" : "off-route" };
}

/** "Place on the map": a tray photo onto a new marker where the map was clicked, typed as an automatic photo marker. Null once it has left the tray. */
export function photoOnMap(d: Draft, url: string, at: Place): Placed | null {
  const k = trayOf(d).indexOf(url), out = k < 0 ? null : takeOut(d, { tray: k });
  if (!out) return null;
  const m: TripMarker = { lat: at.lat, lng: at.lng, label: "Photo", poiType: "other", photos: [url] };
  return { draft: { ...out.draft, markers: [...out.draft.markers, m] }, removed: [], marker: out.draft.markers.length, why: null };
}

/** The reel second under the pointer on the timeline's bar (its left edge and width), clamped to the reel. */
export function timeAtPointer(clientX: number, bar: { left: number; width: number }, totalS: number): number {
  if (!(bar.width > 0)) return 0;
  return Math.min(totalS, Math.max(0, ((clientX - bar.left) / bar.width) * totalS));
}
