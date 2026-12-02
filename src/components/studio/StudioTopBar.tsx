"use client";

import { useEffect, useRef, useState } from "react";
import { BRAND, logoFailedEarly, studioMark } from "@/lib/brand";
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
  const [logoFailed, setLogoFailed] = useState(false);
  const mark = studioMark(BRAND, logoFailed);
  // A logo that failed before React was listening (the server-rendered page) never fires onError here.
  const logoRef = useRef<HTMLImageElement>(null);
  useEffect(() => { const img = logoRef.current; if (img && logoFailedEarly(img.src, img)) setLogoFailed(true); }, []);
  const switchRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // While the trip menu is open: focus its first item, and close it on a pointerdown anywhere else
  // (a document listener, since the glass bar's backdrop-filter would clip a fixed-position scrim).
  useEffect(() => {
    if (!menu) return;
    switchRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const away = (e: PointerEvent) => { if (!switchRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [menu]);
  const closeMenu = () => { setMenu(false); triggerRef.current?.focus(); };

  const live = !!draft?.id && !!trips.find((t) => t.id === draft.id)?.published;
  const pick = (fn: () => void) => { setMenu(false); guarded(fn); };

  return (
    <header className="st-top st-glass">
      <div className="st-brand">
        {/* eslint-disable-next-line @next/next/no-img-element -- a client's logo from any host, sized by CSS */}
        {mark.logo && <img ref={logoRef} src={mark.logo.src} alt={mark.logo.alt} onError={() => setLogoFailed(true)} />}
        <span>{mark.word}</span>
      </div>

      <div className="st-switch" ref={switchRef} onKeyDown={(e) => { if (e.key === "Escape" && menu) closeMenu(); }}>
        <button type="button" ref={triggerRef} className="st-trip" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
          <b>{draft ? draft.title || "Untitled trip" : "Choose a trip"}</b>
          {draft && <i data-pub={live}>{live ? "Live" : "Draft"}</i>}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {menu && (
          <div className="st-menu st-glass" role="menu">
            {trips.map((t) => (
              <button key={t.id} type="button" role="menuitem" data-active={draft?.id === t.id} onClick={() => pick(() => selectTrip(t))}>
                <span>{t.title}</span><i data-pub={t.published}>{t.published ? "Live" : "Draft"}</i>
              </button>
            ))}
            <button type="button" role="menuitem" className="st-menu-new" onClick={() => pick(newTrip)}>+ New trip</button>
          </div>
        )}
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
          {dirty && !busy && <><i aria-hidden="true" title="Unsaved changes" /><span className="st-sr">Unsaved changes</span></>}
        </button>
      </div>
    </header>
  );
}
