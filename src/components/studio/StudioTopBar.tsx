"use client";

import { useState } from "react";
import { BRAND } from "@/lib/brand";
import { useStudio, type StudioView } from "./useStudio";
import { useStudioActions } from "./useStudioActions";

// The top bar: the deployment's brand, the trip switcher (Live / Draft, New trip),
// the Fly-by | Reel switch, and Save with its unsaved dot. Switching trip goes
// through `guarded`, so unsaved edits get the prompt first.

const VIEWS: { id: StudioView; label: string }[] = [{ id: "flyby", label: "Fly-by" }, { id: "reel", label: "Reel" }];

export default function StudioTopBar({ onView }: { onView: (v: StudioView) => void }) {
  const trips = useStudio((s) => s.trips);
  const draft = useStudio((s) => s.draft);
  const dirty = useStudio((s) => s.dirty);
  const busy = useStudio((s) => s.busy);
  const view = useStudio((s) => s.view);
  const { guarded, selectTrip, newTrip } = useStudio.getState();
  const { save } = useStudioActions();
  const [menu, setMenu] = useState(false);

  const live = !!draft?.id && !!trips.find((t) => t.id === draft.id)?.published;
  const pick = (fn: () => void) => { setMenu(false); guarded(fn); };

  return (
    <header className="st-top st-glass">
      <div className="st-brand">
        {/* eslint-disable-next-line @next/next/no-img-element -- a client's logo from any host, sized by CSS */}
        {BRAND.logoUrl && <img src={BRAND.logoUrl} alt={BRAND.name || "Logo"} />}
        <span>Studio</span>
      </div>

      <div className="st-switch">
        <button type="button" className="st-trip" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
          <b>{draft ? draft.title || "Untitled trip" : "Choose a trip"}</b>
          {draft && <i data-pub={live}>{live ? "Live" : "Draft"}</i>}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {menu && (<>
          <button type="button" className="st-scrim" aria-label="Close trip menu" tabIndex={-1} onClick={() => setMenu(false)} />
          <div className="st-menu st-glass" role="menu" onKeyDown={(e) => { if (e.key === "Escape") setMenu(false); }}>
            {trips.map((t) => (
              <button key={t.id} type="button" role="menuitem" data-active={draft?.id === t.id} onClick={() => pick(() => selectTrip(t))}>
                <span>{t.title}</span><i data-pub={t.published}>{t.published ? "Live" : "Draft"}</i>
              </button>
            ))}
            <button type="button" role="menuitem" className="st-menu-new" onClick={() => pick(newTrip)}>+ New trip</button>
          </div>
        </>)}
      </div>

      <div className="st-seg" role="tablist" aria-label="View">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" role="tab" aria-selected={view === v.id} className={view === v.id ? "is-on" : ""}
            onClick={() => onView(v.id)}>{v.label}</button>
        ))}
      </div>

      <div className="st-top-right">
        {/* A full page load on purpose: it fires `beforeunload`, so unsaved edits get the leave warning. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="st-back" href="/">← App</a>
        <button type="button" className="st-save" disabled={busy || !draft} onClick={save}>
          {busy ? "Saving…" : draft?.id ? "Save changes" : "Create trip"}
          {dirty && !busy && <i title="Unsaved changes" aria-label="Unsaved changes" />}
        </button>
      </div>
    </header>
  );
}
