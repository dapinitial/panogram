"use client";

import { create } from "zustand";

// What the Studio's photo work is doing now, for the panels and the alerts to show: an add being
// prepared (photo-add.ts: one at a time, whichever way it came in), the line saying what the last add
// did (tied to the trip it was made on), the uploads of a save (useStudioActions.save), and the tray
// photo "Place on the map" is waiting to place (useAddHere.ts). Strings and
// counts only: the files themselves are in pending-photos.ts.

export type Progress = { done: number; total: number };

export type PhotoJobs = {
  adding: (Progress & { opened: number }) | null; // `opened`: the trip it is for, so another trip never shows its progress
  again: boolean; // another add came while one was running: it was not taken, and the status line says so (PhotoStatus)
  note: { text: string; opened: number } | null;
  uploading: Progress | null;
  placing: { url: string; opened: number } | null; // "Place on the map": the tray photo the next map click places
};

export const usePhotoJobs = create<PhotoJobs>()(() => ({ adding: null, again: false, note: null, uploading: null, placing: null }));
