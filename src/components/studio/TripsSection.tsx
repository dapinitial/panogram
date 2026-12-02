"use client";

import { useState } from "react";
import { hasRoute, useStudio } from "./useStudio";
import { useStudioActions } from "./useStudioActions";

// Trips: the list, New trip, the demo route, and delete with its confirm and LIVE warning.
// The shell keys this panel on `opened`, so a pending confirm never outlives a trip switch.

export default function TripsSection() {
  const trips = useStudio((s) => s.trips);
  const draft = useStudio((s) => s.draft);
  const busy = useStudio((s) => s.busy);
  const { guarded, selectTrip, newTrip, loadDemo } = useStudio.getState();
  const { removeTrip } = useStudioActions();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  const wasLive = !!draft?.id && !!trips.find((t) => t.id === draft.id)?.published;

  async function removeRow(id: string) { if (await removeTrip(id)) setPendingDelete(null); }
  async function del() {
    if (!draft?.id) return;
    useStudio.setState({ busy: true }); await removeTrip(draft.id); useStudio.setState({ busy: false }); setConfirmDel(false);
  }

  return (<>
    <button type="button" className="st-btn is-primary" onClick={() => guarded(newTrip)}>+ New trip</button>
    {(trips.length === 0 || (draft && !hasRoute(draft))) && (
      <button type="button" className="st-btn" onClick={() => guarded(loadDemo)}>Start from the demo route</button>
    )}

    <ul className="st-list">
      {trips.map((t) => (
        <li key={t.id} className="st-item" data-active={draft?.id === t.id}>
          <button type="button" className="st-item-main" onClick={() => guarded(() => selectTrip(t))}>
            <b>{t.title}</b><span>{t.region || "—"}</span>
          </button>
          <span className="st-badge" data-pub={t.published}>{t.published ? "Live" : "Draft"}</span>
          {pendingDelete === t.id ? (
            <span className="st-confirm-row" title={t.published ? "This trip is LIVE — any embed of it will stop working" : "Confirm delete"}>
              {t.published && <span className="st-warn">LIVE</span>}
              <button type="button" className="st-x" title="Confirm delete" aria-label={`Confirm delete ${t.title}`} onClick={() => removeRow(t.id)}>✓</button>
              <button type="button" className="st-undo" title="Cancel" aria-label="Cancel delete" onClick={() => setPendingDelete(null)}>↩</button>
            </span>
          ) : (
            <button type="button" className="st-del" title="Delete trip" aria-label={`Delete ${t.title}`} onClick={() => setPendingDelete(t.id)}>✕</button>
          )}
        </li>
      ))}
    </ul>
    {trips.length === 0 && <p className="st-hint">No trips yet — create one.</p>}

    {draft?.id && !confirmDel && (
      <button type="button" className="st-btn is-danger st-trip-del" onClick={() => setConfirmDel(true)}>Delete trip</button>
    )}
    {draft?.id && confirmDel && (
      <div className="st-confirm" role="alertdialog">
        <span>Delete “{draft.title}”?{wasLive && <span className="st-warn"> It&apos;s LIVE — embeds of it will stop working.</span>}</span>
        <div className="st-two">
          <button type="button" className="st-btn is-danger" disabled={busy} onClick={del}>Yes, delete</button>
          <button type="button" className="st-btn" onClick={() => setConfirmDel(false)}>Cancel</button>
        </div>
      </div>
    )}
  </>);
}
