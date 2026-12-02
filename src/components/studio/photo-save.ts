// What Save does with photos kept on this computer (pending-photos.ts): upload each one, then swap
// its local blob: address for the uploaded https one, everywhere it appears in the draft (markers,
// the tray, its link's key). And what a save sends: links of photos no longer in the trip go.
// Pure apart from the upload, which is a parameter (the real one, the dev page's stand-in, a test's fake).
import { prunePhotoLinks, swapLinkKeys } from "@/lib/reel/photo-links";
import type { UploadResult } from "@/lib/trip-media";
import { trayOf, withReelKey } from "./photo-edit";
import type { Draft } from "./useStudio";

const AT_ONCE = 3; // uploads in flight together: quick on a good line, gentle on a phone's

/** Every photo address in a draft, in order, repeats included: the markers' photos, then the tray. */
export const photoUrls = (d: Pick<Draft, "markers" | "fly">): string[] => [...d.markers.flatMap((m) => m.photos ?? []), ...(d.fly.reel?.unplacedPhotos ?? [])];

/** The draft's photos still kept here (each once): the ones a save must upload first. */
export const pendingIn = (d: Pick<Draft, "markers" | "fly">, isPending: (url: string) => boolean): string[] =>
  [...new Set(photoUrls(d))].filter(isPending);

/**
 * Upload kept photos a few at a time. `swaps` maps each local address that uploaded to its https URL;
 * `errors` says why each other one failed. `onEach` gets how many have finished.
 */
export async function uploadPending(items: { url: string; file: File }[], upload: (file: File) => Promise<UploadResult>, onEach: (done: number) => void): Promise<{ swaps: Map<string, string>; errors: string[] }> {
  const out: (string | { error: string })[] = new Array(items.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      const r = await upload(items[i].file).catch(() => ({ error: "The upload failed." }));
      out[i] = "url" in r ? r.url : r;
      onEach(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, worker));
  const swaps = new Map<string, string>(), errors: string[] = [];
  out.forEach((r, i) => { if (typeof r === "string") swaps.set(items[i].url, r); else errors.push(r.error); });
  return { swaps, errors };
}

/** The draft with every uploaded photo's address swapped in. The same draft (and untouched markers) when none of its photos moved. */
export function swapPhotos(d: Draft, swaps: Map<string, string>): Draft {
  if (!photoUrls(d).some((u) => swaps.has(u))) return d;
  const swap = (urls: string[]) => urls.map((u) => swaps.get(u) ?? u);
  const markers = d.markers.map((m) => (m.photos?.some((u) => swaps.has(u)) ? { ...m, photos: swap(m.photos) } : m));
  let next: Draft = { ...d, markers };
  const tray = trayOf(d);
  if (tray.some((u) => swaps.has(u))) next = withReelKey(next, "unplacedPhotos", swap(tray));
  const links = swapLinkKeys(d.fly.reel?.photoLinks, swaps);
  if (links !== d.fly.reel?.photoLinks) next = withReelKey(next, "photoLinks", links);
  return next;
}

/** What a save sends: links whose photo is no longer in the trip are dropped. The same draft when there is nothing to drop. */
export function forSaving(d: Draft): Draft {
  const links = d.fly.reel?.photoLinks;
  const kept = prunePhotoLinks(links, photoUrls(d));
  return kept === links ? d : withReelKey(d, "photoLinks", kept);
}
