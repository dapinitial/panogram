"use client";

import { createContext, useContext, useRef, useState, type DragEvent } from "react";
import { extractCaptureGeo } from "@/lib/exif";
import type { GeoPhoto } from "@/lib/reel/photo-place";
import { track } from "@/lib/telemetry";
import { uploadTripPhoto, type UploadPhoto } from "@/lib/trip-media";
import { dropTarget } from "./photo-edit";
import { useStudio } from "./useStudio";

// Adding photos: pick or drop images, and for each read its GPS position from the ORIGINAL
// file (the resized upload carries no EXIF), upload the resized copy, then hand all of them
// to the store at once. Without `marker` the store places them by position (placePhotos);
// with it they go onto that marker, or to Unplaced if it was removed meanwhile. What does not fit waits in Unplaced.

/** How a photo is stored. The Studio passes the real upload; the dev page passes a local stand-in. */
export const UploadPhotoContext = createContext<UploadPhoto>(uploadTripPhoto);

/** Photos taken from one drop; the rest are named in a note, not silently lost. */
export const MAX_DROP = 24;
const AT_ONCE = 3; // uploads in flight together: quick on a good line, gentle on a phone's

/** Upload in drop order, a few at a time. Each result is a photo (url and position only) or why it failed. */
async function uploadAll(files: File[], tripId: string, upload: UploadPhoto, onEach: () => void): Promise<{ photos: GeoPhoto[]; errors: string[] }> {
  const out: (GeoPhoto | string)[] = new Array(files.length);
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++, file = files[i];
      const geo = await extractCaptureGeo(file); // the original, before the resize drops its EXIF
      const r = await upload(tripId, file).catch(() => ({ error: "The upload failed." }));
      out[i] = "url" in r ? { url: r.url, lat: geo.lat, lng: geo.lng } : r.error;
      onEach();
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, files.length) }, worker));
  return {
    photos: out.filter((x): x is GeoPhoto => typeof x !== "string"),
    errors: out.filter((x): x is string => typeof x === "string"),
  };
}

const failedText = (errors: string[], total: number) =>
  `${errors.length} of ${total} ${total === 1 ? "photo" : "photos"} could not be added. ${errors[0]}`;
const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

export default function PhotoDrop({ marker }: { marker?: number }) {
  const upload = useContext(UploadPhotoContext);
  const tripId = useStudio((s) => s.draft?.id);
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [note, setNote] = useState("");
  const [over, setOver] = useState(false);
  const [again, setAgain] = useState(false); // a second drop came while one was running

  // Photos are stored under the trip's id, which it gets on its first save.
  if (!tripId) return <p className="st-hint">Save the trip once, then add photos.</p>;

  async function add(list: FileList | null) {
    if (!list?.length || !tripId) return;
    if (progress) { setAgain(true); return; } // one drop at a time; say so rather than drop it silently
    const all = [...list], files = all.slice(0, MAX_DROP);
    const left = all.length - files.length;
    setNote(left > 0 ? `Only ${MAX_DROP} photos are added at a time: add the ${left === 1 ? "last one" : `other ${left}`} in another go.` : "");
    // The trip this drop belongs to (if another is opened before the uploads finish, the store drops the
    // results), and the marker itself, not its index: removing an earlier marker meanwhile shifts indexes.
    const openedAt = useStudio.getState().opened, onto = marker === undefined ? undefined : useStudio.getState().draft?.markers[marker];
    let done = 0;
    setProgress({ done, total: files.length });
    const { photos, errors } = await uploadAll(files, tripId, upload, () => setProgress({ done: ++done, total: files.length }));
    setProgress(null); setAgain(false);
    const st = useStudio.getState();
    const res = st.addPhotos(photos, openedAt, st.draft ? dropTarget(st.draft.markers, onto) : undefined);
    // The editor is on another trip now: the photos are not added there, and saying so once is enough.
    if (st.opened !== openedAt) { if (photos.length) st.setError("Those photos were not added: the trip changed while they were uploading."); return; }
    if (errors.length) st.setError(failedText(errors, files.length));
    // Counts only: never a file name, a URL or a position.
    if (res) track("trip_photo_add", { props: { count: photos.length, placed: res.placed } });
  }

  const busy = !!progress;
  return (
    <div className={"st-drop" + (over ? " is-over" : "") + (marker === undefined ? "" : " is-compact")}
      onDragOver={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}>
      <button type="button" className="st-btn" disabled={busy} onClick={() => input.current?.click()}>
        {marker === undefined ? "+ Add photos" : "+ Add photos here"}
      </button>
      <span className="st-hint" aria-live="polite">
        {busy ? `Adding ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
          : marker === undefined ? `Or drop up to ${MAX_DROP} here. Photos with a GPS position land on the route.` : `Or drop up to ${MAX_DROP} here.`}
      </span>
      {busy && again && <p className="st-warn" role="status">Still adding the last photos…</p>}
      {note && <p className="st-warn">{note}</p>}
      <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp"
        onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
    </div>
  );
}
