"use client";

import type { TripMarker } from "@/lib/db";
import { extractCaptureGeo } from "@/lib/exif";
import { photosAt, type Place } from "@/lib/reel/here";
import type { GeoPhoto } from "@/lib/reel/photo-place";
import { track } from "@/lib/telemetry";
import { resizeTripPhoto } from "@/lib/trip-media";
import { forgetMissing, keepPending } from "./pending-photos";
import { photoUrls } from "./photo-save";
import { dropTarget } from "./photo-edit";
import { usePhotoJobs } from "./photo-jobs";
import { addedText, capText, failedText, STILL_ADDING } from "./photo-words";
import { useStudio } from "./useStudio";

// The one way photos come into a trip, whatever started it: the Markers panel's box, a marker's box,
// a drop anywhere on the Studio, the empty photo card or "+ Photo" at the playhead. For each file: its
// GPS position read from the ORIGINAL (the resized copy carries no EXIF), then the resized copy kept
// on this computer (pending-photos.ts) until Save uploads it. Then all of them go to the store at once:
// placed by position, onto one marker, or at one place on the route ("here"); what does not fit waits
// in Unplaced. One add at a time; at most MAX_ADD files from one; a trip changed meanwhile gets nothing.

/** Photos taken from one add; the rest are named in a note, not silently lost. */
export const MAX_ADD = 24;
const AT_ONCE = 3; // files read and resized together

/** Where an add goes: placed by each photo's own position, onto one marker (held by identity), or at one place. */
export type AddTarget = "gps" | { marker: TripMarker } | { here: Place };
/** Which way it came in, for the counts in `trip_photo_add`. */
export type AddFrom = "panel" | "marker" | "drop" | "here";

type Prepared = { file: File; lat?: number; lng?: number } | { error: string };

async function prepareAll(files: File[], readGps: boolean, onEach: (done: number) => void): Promise<Prepared[]> {
  const out: Prepared[] = new Array(files.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++, file = files[i];
      const geo = readGps ? await extractCaptureGeo(file) : {}; // the original, before the resize drops its EXIF
      const small = await resizeTripPhoto(file).catch(() => ({ error: "That photo could not be read." }));
      out[i] = "file" in small ? { file: small.file, lat: geo.lat, lng: geo.lng } : small;
      onEach(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, files.length) }, worker));
  return out;
}

/**
 * Add photos to the open trip. `note` is said first in the line that reports the add (a drop's left-out files).
 * Gives the marker the first photo landed on (null: all went to Unplaced), or null when nothing was added.
 */
export async function addPhotoFiles(files: File[], to: AddTarget, from: AddFrom, note = ""): Promise<{ marker: number | null } | null> {
  const jobs = usePhotoJobs;
  const start = useStudio.getState();
  if (!start.draft?.id || !files.length) return null;
  // One at a time; the panel says so (or, for an add still running on a trip left behind, the toast).
  const running = jobs.getState().adding;
  if (running) { if (running.opened === start.opened) jobs.setState({ again: true }); else start.setError("Still adding photos to the last trip. Try again in a moment."); return null; }
  const take = files.slice(0, MAX_ADD), total = take.length;
  const openedAt = start.opened;
  jobs.setState({ adding: { done: 0, total, opened: openedAt }, note: null });
  const prepared = await prepareAll(take, to === "gps", (done) => jobs.setState({ adding: { done, total, opened: openedAt } }));
  const again = jobs.getState().again; // another add came meanwhile: the result line says so
  jobs.setState({ adding: null, again: false });

  const st = useStudio.getState();
  const ready = prepared.filter((p): p is Extract<Prepared, { file: File }> => "file" in p);
  const errors = prepared.flatMap((p) => ("error" in p ? [p.error] : []));
  // The editor is on another trip now: nothing is added there, and saying so once is enough.
  if (st.opened !== openedAt || !st.draft) { if (ready.length) st.setError("Those photos were not added: the trip changed while they were being added."); return null; }
  if (errors.length) st.setError(failedText(errors, total));
  if (!ready.length) return null;

  // Kept and handed over with no wait between, so the draft holds every kept address from here on.
  const kept: GeoPhoto[] = ready.map((p) => ({ url: keepPending(p.file), lat: p.lat, lng: p.lng }));
  const photos = typeof to === "object" && "here" in to ? photosAt(kept.map((k) => k.url), to.here) : kept;
  const onto = typeof to === "object" && "marker" in to ? dropTarget(st.draft.markers, to.marker) : undefined;
  const res = st.addPhotos(photos, openedAt, onto);
  const after = useStudio.getState().draft;
  forgetMissing(after ? photoUrls(after) : []);
  if (!res || !after) return null;

  const text = [note, capText(files.length, MAX_ADD), addedText(kept.length, res.placed, res.full), again && STILL_ADDING].filter(Boolean).join(" ");
  jobs.setState({ note: { text, opened: openedAt } });
  // Counts only: never a file name, a URL or a position.
  track("trip_photo_add", { props: { count: kept.length, placed: res.placed, from } });
  const first = kept.find((k) => after.markers.some((m) => m.photos?.includes(k.url)));
  return { marker: first ? after.markers.findIndex((m) => m.photos?.includes(first.url)) : null };
}
