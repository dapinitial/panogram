"use client";

import { importPlotFile } from "@/lib/plot-import";
import { track } from "@/lib/telemetry";
import {
  loadTrips, createTrip, updateTrip, deleteTrip, loadTripEditors, grantTripEditor,
  inviteTripEditor, loadTripInvites, revokeTripInvite,
} from "@/lib/db";
import { unsavablePhotos } from "./photo-edit";
import { hasRoute, useStudio } from "./useStudio";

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

async function save(): Promise<void> {
  const { draft, opened } = st();
  if (!draft) return;
  if (!draft.title.trim()) { st().setError("Give the trip a title."); return; }
  if (!hasRoute(draft)) { st().setError("Upload a route (GPX or GeoJSON) first."); return; }
  // The one door every photo URL passes on its way to the database (this is the only caller of
  // createTrip and updateTrip): only uploaded https photos go through. A local preview (the dev
  // page's blob: URLs) is fine in the open draft but must never reach a stored trip.
  if (unsavablePhotos(draft).length) { st().setError("This trip has photos that were never uploaded, so it cannot be saved. Remove them first."); return; }
  useStudio.setState({ busy: true, error: "" });
  const input = {
    title: draft.title, region: draft.region, route: draft.route, markers: draft.markers,
    color: draft.color, summitM: draft.summitM, distanceM: draft.distanceM, gainM: draft.gainM,
    autoplay: draft.autoplay, published: draft.published, fly: draft.fly,
  };
  const res = draft.id ? await updateTrip(draft.id, input) : await createTrip(input, st().trips.map((t) => t.slug));
  if ("error" in res) { useStudio.setState({ busy: false, error: res.error }); return; }
  track("trip_save", { props: { published: res.trip.published, new: !draft.id } });
  // `draft` and `opened` are what the save started from: edits typed meanwhile stay (and stay
  // unsaved), and a trip opened meanwhile is not given this trip's id.
  st().markSaved(res.trip, draft, opened);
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
