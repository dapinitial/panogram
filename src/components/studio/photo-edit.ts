// The Studio's photo edits as pure functions over a draft: adding a drop's results, moving,
// reordering and removing, and the check that keeps unsaved local previews out of a saved trip.
// No store, network or DOM: useStudio calls these inside its `edit`, so every change marks the
// draft unsaved. Removing only drops a URL (and the photo's link): the uploaded file stays in storage.
import type { FlyConfig, TripMarker } from "@/lib/db";
import { withPhotoLink } from "@/lib/reel/photo-links";
import { placePhotos, placementTracks, type GeoPhoto } from "@/lib/reel/photo-place";
import { MAX_PHOTOS_PER_MARKER, type ReelConfig } from "@/lib/reel/types";
import type { Draft } from "./useStudio";

/** Where a photo is now: on a marker (its place in the marker's list) or in the Unplaced tray. */
export type PhotoFrom = { marker: number; index: number } | { tray: number };
/** Where it can go: onto a marker (at a position, default last) or back to Unplaced. */
export type PhotoTo = number | "tray";

// A marker's photos and the Unplaced tray as stored: an empty list is no key at all, like the caption.
const withPhotos = (m: TripMarker, photos: string[]): TripMarker => {
  const next: TripMarker = { ...m, photos };
  if (!photos.length) delete next.photos;
  return next;
};
export const trayOf = (d: Draft): string[] => d.fly.reel?.unplacedPhotos ?? [];
const withTray = (d: Draft, tray: string[]): Draft => {
  const reel: ReelConfig = { ...d.fly.reel, unplacedPhotos: tray };
  if (!tray.length) delete reel.unplacedPhotos;
  return { ...d, fly: { ...d.fly, reel } };
};

/** A marker placePhotos made and nobody has touched since: exactly its name, type and no caption. */
const isAutoPhotoMarker = (m: TripMarker) => m.label === "Photo" && m.poiType === "other" && !m.caption?.trim();

/**
 * Markers that lost their last photo in this edit and were only ever automatic photo markers go too.
 * A marker someone named, retyped or captioned always stays. Returns the indexes removed.
 */
function pruneEmptied(before: TripMarker[], after: TripMarker[]): { markers: TripMarker[]; removed: number[] } {
  const removed: number[] = [];
  const markers = after.filter((m, i) => {
    const gone = !!before[i]?.photos?.length && !m.photos?.length && isAutoPhotoMarker(m);
    if (gone) removed.push(i);
    return !gone;
  });
  return { markers, removed };
}

export type PhotoEdit = { draft: Draft; removed: number[] };

/**
 * Where a drop onto one marker goes once its uploads finish. The marker is held by identity from the
 * drop, since markers removed meanwhile shift the indexes: its index now, or Unplaced if it is gone
 * (an edit to that marker also makes it a new object, so its photos then wait in Unplaced too).
 * No marker (a drop on the list): undefined, placed by position.
 */
export function dropTarget(markers: TripMarker[], dropped: TripMarker | undefined): PhotoTo | undefined {
  if (!dropped) return undefined;
  const i = markers.indexOf(dropped);
  return i < 0 ? "tray" : i;
}

/** A drop's results: onto marker `to` (up to the limit), all to Unplaced, or placed by position; whatever does not fit goes to Unplaced (`full` counts those that went there because a marker was full). */
export function addPhotos(d: Draft, photos: GeoPhoto[], to?: PhotoTo): PhotoEdit & { placed: number; full: number } {
  const urls = photos.map((p) => p.url);
  const target = to === undefined || to === "tray" ? undefined : d.markers[to];
  let placed: { markers: TripMarker[]; unplaced: string[]; full: string[] };
  if (to === "tray") {
    placed = { markers: d.markers, unplaced: urls, full: [] };
  } else if (target) {
    const room = Math.max(0, MAX_PHOTOS_PER_MARKER - (target.photos?.length ?? 0));
    placed = { markers: d.markers.map((m) => (m === target ? withPhotos(m, [...(m.photos ?? []), ...urls.slice(0, room)]) : m)), unplaced: urls.slice(room), full: urls.slice(room) };
  } else {
    placed = placePhotos(placementTracks(d.route), d.markers, photos); // no route: every photo is unplaced
  }
  const next = { ...d, markers: placed.markers };
  return { draft: placed.unplaced.length ? withTray(next, [...trayOf(d), ...placed.unplaced]) : next, removed: [], placed: photos.length - placed.unplaced.length, full: placed.full.length };
}

/**
 * Move a photo onto marker `to` at `at` (default last; a reorder when it is already there) or to the tray.
 * Null when nothing changes or it cannot: no such photo or marker, or a full marker for a photo from elsewhere.
 */
export function movePhoto(d: Draft, from: PhotoFrom, to: PhotoTo, at?: number): PhotoEdit | null {
  const fromTray = "tray" in from;
  const url = fromTray ? trayOf(d)[from.tray] : d.markers[from.marker]?.photos?.[from.index];
  if (url === undefined || (fromTray && to === "tray")) return null;
  if (to !== "tray") {
    const target = d.markers[to];
    if (!target) return null;
    if ((fromTray || from.marker !== to) && (target.photos?.length ?? 0) >= MAX_PHOTOS_PER_MARKER) return null;
  }
  const moved = d.markers.map((m, i) => {
    const leaves = !fromTray && i === from.marker;
    if (i !== to && !leaves) return m;
    const photos = (m.photos ?? []).filter((_, j) => !leaves || j !== from.index);
    if (i === to) photos.splice(Math.min(at ?? photos.length, photos.length), 0, url);
    return withPhotos(m, photos);
  });
  const { markers, removed } = pruneEmptied(d.markers, moved);
  const tray = fromTray ? trayOf(d).filter((_, j) => j !== from.tray) : to === "tray" ? [...trayOf(d), url] : null;
  const next = { ...d, markers };
  return { draft: tray ? withTray(next, tray) : next, removed };
}

/** The draft without `url`'s link once that photo is nowhere in it (the same photo can sit twice); no links left is no key, and no empty reel. */
function dropLinkOf(d: Draft, url: string): Draft {
  const links = d.fly.reel?.photoLinks;
  if (!links || !Object.hasOwn(links, url) || [...d.markers.flatMap((m) => m.photos ?? []), ...trayOf(d)].includes(url)) return d;
  return withReelKey(d, "photoLinks", withPhotoLink(links, url, undefined));
}

/** The draft with one reel setting set, or without its key when undefined; no settings left is no reel key (as an old trip was loaded). */
export function withReelKey<K extends keyof ReelConfig>(d: Draft, key: K, value: ReelConfig[K]): Draft {
  const reel: ReelConfig = { ...d.fly.reel, [key]: value };
  if (value === undefined) delete reel[key];
  const fly: FlyConfig = { ...d.fly, reel };
  if (!Object.keys(reel).length) delete fly.reel;
  return { ...d, fly };
}

/** Drop a photo's URL (the file stays in storage), and its link. Null when there is no such photo, so nothing is marked unsaved. */
export function removePhoto(d: Draft, from: PhotoFrom): PhotoEdit | null {
  if ("tray" in from) {
    const tray = trayOf(d);
    if (from.tray < 0 || from.tray >= tray.length) return null;
    return { draft: dropLinkOf(withTray(d, tray.filter((_, j) => j !== from.tray)), tray[from.tray]), removed: [] };
  }
  const url = d.markers[from.marker]?.photos?.[from.index];
  if (url === undefined) return null;
  const after = d.markers.map((m, i) => (i === from.marker ? withPhotos(m, (m.photos ?? []).filter((_, j) => j !== from.index)) : m));
  const { markers, removed } = pruneEmptied(d.markers, after);
  return { draft: dropLinkOf({ ...d, markers }, url), removed };
}

/** Selection after markers were removed: cleared if its marker went, shifted down past the ones before it. */
export function selectionAfter(sel: number | null, removed: number[]): number | null {
  if (sel === null || removed.includes(sel)) return null;
  return sel - removed.filter((i) => i < sel).length;
}

/**
 * Photo addresses a trip must never be saved with: anything not https (a local preview `blob:`,
 * a `data:` URL). Only uploaded photos have public https URLs; a photo kept on this computer is a blob:
 * address until Save uploads it, so one still here after the uploads (its file lost) stops the save.
 */
export function unsavablePhotos(d: Pick<Draft, "markers" | "fly">): string[] {
  const all = [...d.markers.flatMap((m) => m.photos ?? []), ...(d.fly.reel?.unplacedPhotos ?? [])];
  return all.filter((u) => !/^https:\/\//i.test(u));
}
