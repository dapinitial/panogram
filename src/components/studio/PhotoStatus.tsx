"use client";

import { usePhotoJobs } from "./photo-jobs";
import { useStudio } from "./useStudio";

// One line in the Studio's alerts about photos being added, whichever way they came in (the panel, a
// drop anywhere, the film's card, "+ Photo"): "Adding 3 of 12…" while it runs, then what it did
// ("12 photos added: 9 on the route, 3 in Unplaced."), until dismissed or the next add. Only for the
// trip it was made on.

/** Whether the line has anything to say now (the alerts box shows only when something does). */
export function usePhotoStatus(): string {
  const opened = useStudio((s) => s.opened);
  const adding = usePhotoJobs((s) => s.adding), note = usePhotoJobs((s) => s.note);
  if (adding?.opened === opened) return `Adding ${Math.min(adding.done + 1, adding.total)} of ${adding.total}…`;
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
