"use client";

// Photos added in the Studio but not yet uploaded: each resized File, held in this tab under the
// local blob: address the draft carries until Save uploads it (photo-save.ts, useStudioActions.save).
// Not in the store: a File is neither serialisable nor cheap to compare. Every address is released
// once its photo leaves the draft (removed, swapped for its uploaded address, another trip opened,
// the trip closed: the subscription below) or the page goes (useReleaseKeptPhotos, in StudioShell).
// When only the Studio's view unmounts, the draft (a module store) outlives it with its addresses, so
// only what it no longer holds is released then: releasing all would break its photos and lose them.
// Browser memory only: nothing here touches storage.
import { useEffect } from "react";
import { photoUrls } from "./photo-save";
import { useStudio } from "./useStudio";

const held = new Map<string, File>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; for (const fn of listeners) fn(); };

/** Keep a resized photo here; its local address goes into the draft. */
export function keepPending(file: File): string {
  const url = URL.createObjectURL(file);
  held.set(url, file);
  changed();
  return url;
}

export const isPending = (url: string): boolean => held.has(url);
/** The file to upload for a kept photo's address. */
export const pendingFile = (url: string): File | undefined => held.get(url);

/** Release every kept photo not among `urls` (the open draft's photos). */
export function forgetMissing(urls: Iterable<string>): void {
  const keep = new Set(urls);
  let any = false;
  for (const url of [...held.keys()]) if (!keep.has(url)) { held.delete(url); URL.revokeObjectURL(url); any = true; }
  if (any) changed();
}

/** Release every kept photo: the page is going. */
export const forgetAll = (): void => forgetMissing([]);

/** Release what the open draft does not hold (the Studio's view is going; the draft stays). */
export const forgetUnheld = (): void => { const d = useStudio.getState().draft; forgetMissing(d ? photoUrls(d) : []); };

/** For useSyncExternalStore: a number that changes whenever what is kept changes. */
export const pendingVersion = (): number => version;
export function subscribePending(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

// Whenever the open draft changes, what it no longer holds is released.
useStudio.subscribe((s, prev) => { if (s.draft !== prev.draft && held.size) forgetMissing(s.draft ? photoUrls(s.draft) : []); });

/**
 * The Studio's: every kept photo is released when the page goes (not when it is only put in the
 * back-forward cache); when the Studio's view unmounts, only what the draft no longer holds.
 */
export function useReleaseKeptPhotos(): void {
  useEffect(() => {
    const gone = (e: PageTransitionEvent) => { if (!e.persisted) forgetAll(); };
    window.addEventListener("pagehide", gone);
    return () => { window.removeEventListener("pagehide", gone); forgetUnheld(); };
  }, []);
}
