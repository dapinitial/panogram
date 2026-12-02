"use client";

import { alertsHeightRef } from "./alerts-height";
import PhotoStatus, { usePhotoStatus } from "./PhotoStatus";
import { DROP_TEXT, replaceQuestion } from "./route-drop";
import { useStudio } from "./useStudio";

// The Studio's alerts, stacked under the top bar: a save that would switch a live embed's film, the
// unsaved-changes prompt, the "replace the route?" question for a dropped route, the error toast, and
// the line about photos being added (PhotoStatus).

type Props = { embedChange: string | null; askReplace: { file: File } | null; onReplace: () => void; onKeep: () => void };

export default function StudioAlerts({ embedChange, askReplace, onReplace, onKeep }: Props) {
  const pendingNav = useStudio((s) => s.pendingNav);
  const error = useStudio((s) => s.error);
  const section = useStudio((s) => s.section);
  const view = useStudio((s) => s.view);
  const { setError, confirmNav, cancelNav } = useStudio.getState();
  const photos = usePhotoStatus();
  if (!(pendingNav || askReplace || error || embedChange || photos)) return null;
  return (
    <div className="st-alerts" ref={alertsHeightRef}>
      {embedChange && section !== "share" && !(section === "look" && view === "flyby") && <div className="st-unsaved st-glass" role="alert"><span>{embedChange}</span></div>}
      {pendingNav && (
        <div className="st-unsaved st-glass" role="alertdialog" aria-label="Unsaved changes">
          <span>You have unsaved changes on this trip.</span>
          <button type="button" className="st-btn" onClick={confirmNav}>Discard changes</button>
          <button type="button" className="st-btn is-primary" onClick={cancelNav}>Keep editing</button>
        </div>
      )}
      {askReplace && (
        <div className="st-unsaved st-glass" role="alertdialog" aria-label="Replace the route">
          <span>{replaceQuestion(askReplace.file.name)}</span>
          <button type="button" className="st-btn" onClick={onReplace}>{DROP_TEXT.replace}</button>
          <button type="button" className="st-btn is-primary" onClick={onKeep}>{DROP_TEXT.keep}</button>
        </div>
      )}
      {error && (
        <div className="st-toast st-glass" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss">✕</button>
        </div>
      )}
      <PhotoStatus text={photos} />
    </div>
  );
}
