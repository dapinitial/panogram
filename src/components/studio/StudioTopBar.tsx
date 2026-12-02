"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { BRAND, logoFailedEarly, studioMark } from "@/lib/brand";
import { usePhotoJobs } from "./photo-jobs";
import { uploadingText } from "./photo-words";
import { UploadPhotoContext } from "./upload-context";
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
  const upload = useContext(UploadPhotoContext); // stores the photos kept on this computer, as the save begins
  const uploading = usePhotoJobs((s) => s.uploading);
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
    // As wide as its longest row, up to 420 px or the room right of the trigger less a margin, whichever
    // is less, and never past the window's edge (min-width too, which would beat max-width). Again on resize.
    const fit = () => {
      const el = switchRef.current?.querySelector<HTMLElement>('[role="menu"]'), left = triggerRef.current?.getBoundingClientRect().left ?? 0;
      const room = Math.max(0, window.innerWidth - left - 12);
      if (el) { el.style.maxWidth = `${Math.min(420, room)}px`; el.style.minWidth = `min(100%, ${room}px)`; }
    };
    fit();
    switchRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const away = (e: PointerEvent) => { if (!switchRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("pointerdown", away);
    window.addEventListener("resize", fit);
    return () => { document.removeEventListener("pointerdown", away); window.removeEventListener("resize", fit); };
  }, [menu]);
  const closeMenu = () => { setMenu(false); triggerRef.current?.focus(); };
  // The menu's keys: Escape closes it (focus back on the trigger), Tab moves on and closes it,
  // the arrows, Home and End move between its rows.
  const menuKeys = (e: React.KeyboardEvent) => {
    if (!menu) return;
    if (e.key === "Escape") { e.preventDefault(); closeMenu(); return; } // handled: an open sheet stays open (useSheet)
    if (e.key === "Tab") { setMenu(false); return; }
    const items = Array.from(switchRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined || !items.length) return;
    e.preventDefault();
    items[(to + items.length) % items.length].focus();
  };

  const live = !!draft?.id && !!trips.find((t) => t.id === draft.id)?.published;
  const pick = (fn: () => void) => { setMenu(false); guarded(fn); };

  return (
    <header className="st-top st-glass">
      <div className="st-brand">
        {/* eslint-disable-next-line @next/next/no-img-element -- a client's logo from any host, sized by CSS */}
        {mark.logo && <img ref={logoRef} src={mark.logo.src} alt={mark.logo.alt} onError={() => setLogoFailed(true)} />}
        <span>{mark.word}</span>
      </div>

      <div className="st-switch" ref={switchRef} onKeyDown={menuKeys}>
        <button type="button" ref={triggerRef} className="st-trip" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
          <b>{draft ? draft.title || "Untitled trip" : "Choose a trip"}</b>
          {draft && <i data-pub={live}>{live ? "Live" : "Draft"}</i>}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {menu && (
          <div className="st-menu st-glass" role="menu">
            {/* The trips scroll; "+ New trip" stays pinned below them. The open trip is marked by a tick and aria-current, not colour alone. */}
            <div className="st-menu-list">
              {trips.map((t) => {
                const current = draft?.id === t.id;
                return (
                  <button key={t.id} type="button" role="menuitem" aria-current={current || undefined} data-active={current} title={t.title}
                    onClick={() => pick(() => selectTrip(t))}>
                    <svg className="st-menu-tick" viewBox="0 0 24 24" aria-hidden="true">{current && <path d="M5 12.5l4.5 4.5L19 7.5" />}</svg>
                    <span>{t.title || "Untitled trip"}</span><i data-pub={t.published}>{t.published ? "Live" : "Draft"}</i>
                  </button>
                );
              })}
            </div>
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
        <button type="button" className="st-save" disabled={busy || !draft} onClick={() => save(upload)}>
          {uploading ? uploadingText(uploading.done, uploading.total) : busy ? "Saving…" : draft?.id ? "Save changes" : "Create trip"}
          {dirty && !busy && <><i aria-hidden="true" title="Unsaved changes" /><span className="st-sr">Unsaved changes</span></>}
        </button>
      </div>
    </header>
  );
}
