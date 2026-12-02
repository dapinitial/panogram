"use client";

import { importPlotFile } from "@/lib/plot-import";
import { track } from "@/lib/telemetry";
import {
  loadTrips, createTrip, updateTrip, deleteTrip, loadTripEditors, grantTripEditor,
  inviteTripEditor, loadTripInvites, revokeTripInvite,
} from "@/lib/db";
import type { UploadPhoto } from "@/lib/trip-media";
import { isPending, pendingFile } from "./pending-photos";
import { unsavablePhotos } from "./photo-edit";
import { usePhotoJobs } from "./photo-jobs";
import { forSaving, pendingIn, swapPhotos, uploadPending } from "./photo-save";
import { uploadFailedText } from "./photo-words";
import { hasRoute, useStudio, type Draft } from "./useStudio";

// Every network call the Studio makes, lifted unchanged from the old TripStudio.tsx.
// The store stays synchronous; these read it with getState() and hand results back.
// Each returns whether it worked, so a panel can clear its own confirm on success.

const st = () => useStudio.getState();

async function refresh() { st().setTrips(await loadTrips()); }
async function refreshEditors() { st().setTeam(await loadTripEditors(), await loadTripInvites()); }

/**
 * Import a route file into the open draft (or a new one). The format read, or null when it failed or
 * another trip was opened while it was read (the toast says why): it belongs to the trip it was started on.
 */
async function importFile(file: File | undefined): Promise<"gpx" | "geojson" | null> {
  if (!file) return null;
  st().setError("");
  const openedAt = st().opened;
  const res = await importPlotFile(file);
  if (st().opened !== openedAt) { st().setError("That route file was not used: another trip was opened while it was read."); return null; }
  if ("error" in res) { st().setError(res.error); return null; }
  st().applyImport(res.plot);
  return res.format;
}

/**
 * Upload the photos kept on this computer (pending-photos.ts), and swap each one's https URL into the
 * open draft, if it is still this trip's, whatever else failed: a second save does not upload them
 * again. Gives the started-from draft with the swaps (what is sent) and the draft that send is
 * (markSaved's `savedFrom`), or null when any upload failed (the toast says how many and why).
 */
async function uploadKept(draft: Draft, opened: number, upload: UploadPhoto | undefined): Promise<{ sent: Draft; from: Draft } | null> {
  const urls = upload && draft.id ? pendingIn(draft, isPending) : [];
  if (!urls.length) return { sent: draft, from: draft };
  const id = draft.id as string, items = urls.flatMap((url) => { const file = pendingFile(url); return file ? [{ url, file }] : []; });
  usePhotoJobs.setState({ uploading: { done: 0, total: items.length } });
  const { swaps, errors } = await uploadPending(items, (f) => upload!(id, f), (done) => usePhotoJobs.setState({ uploading: { done, total: items.length } }));
  usePhotoJobs.setState({ uploading: null });
  const now = st();
  const here = now.opened === opened && now.draft ? now.draft : null;
  // Edits typed meanwhile are kept: the swap is made in the draft as it is now.
  const swapped = here ? swapPhotos(here, swaps) : null;
  if (here && swapped !== here) useStudio.setState({ draft: swapped });
  if (errors.length) { useStudio.setState({ busy: false, error: uploadFailedText(errors, items.length) }); return null; }
  const sent = swapPhotos(draft, swaps);
  // Nothing typed meanwhile: the swapped draft is exactly what is sent, so the save clears `dirty`.
  return { sent, from: here === draft && swapped ? swapped : draft };
}

/** `upload` stores a kept photo (the Save button passes UploadPhotoContext's); without it kept photos are refused below. */
async function save(upload?: UploadPhoto): Promise<void> {
  const { draft, opened } = st();
  if (!draft) return;
  if (!draft.title.trim()) { st().setError("Give the trip a title."); return; }
  if (!hasRoute(draft)) { st().setError("Upload a route (GPX or GeoJSON) first."); return; }
  useStudio.setState({ busy: true, error: "" });
  const kept = await uploadKept(draft, opened, upload);
  if (!kept) return;
  const sent = forSaving(kept.sent);
  // The one door every photo URL passes on its way to the database (this is the only caller of
  // createTrip and updateTrip): only uploaded https photos go through. A local preview (a blob: URL
  // still kept on this computer) is fine in the open draft but must never reach a stored trip.
  if (unsavablePhotos(sent).length) { useStudio.setState({ busy: false, error: "This trip has photos that were never uploaded, so it cannot be saved. Remove them first." }); return; }
  const input = {
    title: sent.title, region: sent.region, route: sent.route, markers: sent.markers,
    color: sent.color, summitM: sent.summitM, distanceM: sent.distanceM, gainM: sent.gainM,
    autoplay: sent.autoplay, published: sent.published, fly: sent.fly,
  };
  const res = sent.id ? await updateTrip(sent.id, input) : await createTrip(input, st().trips.map((t) => t.slug));
  if ("error" in res) { useStudio.setState({ busy: false, error: res.error }); return; }
  track("trip_save", { props: { published: res.trip.published, new: !sent.id } });
  // `kept.from` and `opened` are what the save started from: edits typed meanwhile stay (and stay
  // unsaved), and a trip opened meanwhile is not given this trip's id.
  st().markSaved(res.trip, kept.from, opened);
}

// Delete by id: the list updates at once and the editor closes if that trip was open.
async function removeTrip(id: string): Promise<boolean> {
  const ok = await deleteTrip(id);
  if (!ok) { st().setError("Delete failed — check you have editor access."); return false; }
  st().dropTrip(id);
  return true;
}

async function revokeEditor(handle: string): Promise<void> {
  const ok = await grantTripEditor(handle, false);
  if (ok) await refreshEditors(); else st().setError(`Couldn't remove @${handle}.`);
}

async function invite(email: string): Promise<boolean> {
  const e = email.trim(); if (!e || !e.includes("@")) { st().setError("Enter a valid email to invite."); return false; }
  const ok = await inviteTripEditor(e);
  if (ok) { st().setError(""); await refreshEditors(); return true; }
  st().setError(`Couldn't invite ${e} — check you have editor access.`);
  return false;
}

async function unInvite(email: string): Promise<void> {
  const ok = await revokeTripInvite(email);
  if (ok) await refreshEditors(); else st().setError(`Couldn't cancel the invite for ${email}.`);
}

const actions = { save, removeTrip, importFile, invite, unInvite, revokeEditor, refresh, refreshEditors };

/** The Studio's async actions. Stable: the same functions on every render. */
export function useStudioActions() { return actions; }
