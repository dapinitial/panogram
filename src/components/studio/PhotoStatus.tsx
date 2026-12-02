"use client";

import { usePhotoJobs } from "./photo-jobs";
import { STILL_ADDING } from "./photo-words";
import { useStudio, type Draft } from "./useStudio";

// One line in the Studio's alerts about photos being added, whichever way they came in (the panel, a
// drop anywhere, the film's card, "+ Photo"): "Adding 3 of 12…" while it runs, then what it did
// ("12 photos added: 9 on the route, 3 in Unplaced."), until dismissed, the next add, or the next edit
// of the trip's photos (a placed or moved photo would make it untrue). Only for the trip it was made on.
// A second add while one runs, from anywhere, is not taken: the line says so (STILL_ADDING).

const photosOf = (d: Draft | null) => (d ? [...d.markers.map((m) => (m.photos ?? []).join("\n")), "|", ...(d.fly.reel?.unplacedPhotos ?? [])].join("\n") : "");
// The next photo edit clears the line. An add's own edit lands before its line is written, so it stays.
useStudio.subscribe((s, prev) => {
  if (s.draft !== prev.draft && usePhotoJobs.getState().note && photosOf(s.draft) !== photosOf(prev.draft)) usePhotoJobs.setState({ note: null });
});

/** Whether the line has anything to say now (the alerts box shows only when something does). */
export function usePhotoStatus(): string {
  const opened = useStudio((s) => s.opened);
  const adding = usePhotoJobs((s) => s.adding), note = usePhotoJobs((s) => s.note);
  const again = usePhotoJobs((s) => s.again);
  if (adding?.opened === opened) return `Adding ${Math.min(adding.done + 1, adding.total)} of ${adding.total}…${again ? ` ${STILL_ADDING}` : ""}`;
  return note?.opened === opened ? note.text : "";
}

export default function PhotoStatus({ text }: { text: string }) {
  if (!text) return null;
  const done = !usePhotoJobs.getState().adding;
  return (
    <div className="st-note st-glass" role="status">
      <span>{text}</span>
      {done && <button type="button" onClick={() => usePhotoJobs.setState({ note: null })} aria-label="Dismiss">✕</button>}
    </div>
  );
}
