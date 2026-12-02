"use client";

import { useRef, useState, type DragEvent } from "react";
import { PHOTO_TYPES } from "@/lib/photo-types";
import { addPhotoFiles, MAX_ADD } from "./photo-add";
import { usePhotoJobs } from "./photo-jobs";
import { useStudio } from "./useStudio";

// The Markers panel's box ("+ Add photos") and each open marker's ("+ Add photos here"): pick or drop
// images. The work is photo-add.ts, the one pipeline every way in shares: without `marker` the photos
// are placed by their own position; with it they go onto that marker (or Unplaced if it was removed
// meanwhile). What the add did is said in the Studio's alerts (PhotoStatus).

const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

export default function PhotoDrop({ marker }: { marker?: number }) {
  const tripId = useStudio((s) => s.draft?.id);
  const opened = useStudio((s) => s.opened);
  const adding = usePhotoJobs((s) => s.adding), again = usePhotoJobs((s) => s.again);
  const progress = adding?.opened === opened ? adding : null; // an add still running for a trip left behind is not this one's
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  // An add is tied to the trip's id, which it gets on its first save.
  if (!tripId) return <p className="st-hint">Save the trip once, then add photos.</p>;

  function add(list: FileList | null) {
    if (!list?.length) return;
    // The marker itself, not its index: removing an earlier marker meanwhile shifts indexes.
    const onto = marker === undefined ? undefined : useStudio.getState().draft?.markers[marker];
    void addPhotoFiles([...list], onto ? { marker: onto } : "gps", marker === undefined ? "panel" : "marker");
  }

  const busy = !!progress;
  return (
    <div className={"st-drop" + (over ? " is-over" : "") + (marker === undefined ? "" : " is-compact")}
      onDragOver={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
      <button type="button" className="st-btn" disabled={busy} onClick={() => input.current?.click()}>
        {marker === undefined ? "+ Add photos" : "+ Add photos here"}
      </button>
      <span className="st-hint" aria-live="polite">
        {busy ? `Adding ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
          : marker === undefined ? `Or drop up to ${MAX_ADD} here. Photos with a GPS position land on the route.` : `Or drop up to ${MAX_ADD} here.`}
      </span>
      {busy && again && <p className="st-warn" role="status">Still adding the last photos…</p>}
      <input ref={input} type="file" hidden multiple accept={PHOTO_TYPES.join(",")}
        onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
    </div>
  );
}
