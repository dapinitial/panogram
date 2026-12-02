// The Studio's sentences about adding, keeping and uploading photos, in one place. Pure.
import { MAX_PHOTOS_PER_MARKER } from "@/lib/reel/types";

const photos = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

/** Where an add's photos went. `full`: they were all sent to one place, so any in Unplaced did not fit there. */
export function addedText(added: number, placed: number, full = false): string {
  const tray = added - placed;
  const parts = [placed > 0 && `${placed} on the route`, tray > 0 && `${tray} in Unplaced${full ? ` (a marker holds ${MAX_PHOTOS_PER_MARKER})` : ""}`];
  return `${photos(added)} added: ${parts.filter(Boolean).join(", ")}.`;
}

/** The note for files past the cap of one add; "" when nothing was left. */
export function capText(dropped: number, max: number): string {
  const left = dropped - max;
  return left > 0 ? `Only ${max} photos are added at a time: add the ${left === 1 ? "last one" : `other ${left}`} in another go.` : "";
}

/** Photos that could not be added (read, resized), with the first reason. */
export const failedText = (errors: string[], total: number) =>
  `${errors.length} of ${photos(total)} could not be added. ${errors[0]}`;

/** By the Markers panel while any photo of the open trip is kept here and not yet uploaded; "" for none. */
export const pendingText = (n: number) =>
  n === 0 ? "" : n === 1 ? "1 photo is on this computer only. It uploads when you save." : `${n} photos are on this computer only. They upload when you save.`;

/** On the Save button while the kept photos upload. `done` have finished. */
export const uploadingText = (done: number, total: number) => `Uploading ${Math.min(done + 1, total)} of ${total}…`;

/** A save stopped because some uploads failed: how many, and the first reason. */
export const uploadFailedText = (errors: string[], total: number) =>
  `${errors.length} of ${photos(total)} could not be uploaded, so the trip was not saved. ${errors[0]}`;
