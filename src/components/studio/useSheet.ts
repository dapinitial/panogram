"use client";

import { useEffect, useRef, useState } from "react";
import { SHEET_MEDIA, sheetAfter, type SheetSize } from "./sheet";
import { useStudio } from "./useStudio";

// The inspector's bottom-sheet behaviour on a phone: its height (half or tall, from the handle by tap,
// drag or keyboard) and Escape to close. View state only: it never touches the draft or `dirty`.
// Wider than a phone the handle is hidden and Escape is left alone, so the side panel works as before.

/** True while the inspector is drawn as a bottom sheet (SHEET_MEDIA, the phone blocks in globals.css). */
export const isSheet = () => typeof window !== "undefined" && window.matchMedia(SHEET_MEDIA).matches;

export function useSheet() {
  const section = useStudio((s) => s.section);
  const openSection = useStudio((s) => s.openSection);
  const [size, setSize] = useState<SheetSize>("half");
  // Every section opens at the lower height, so the map or the reel stays in view.
  const [shownFor, setShownFor] = useState(section);
  if (shownFor !== section) { setShownFor(section); setSize("half"); }

  const apply = (g: "tap" | number) => {
    const next = sheetAfter(size, g);
    if (next === "closed") openSection(null); else setSize(next);
  };

  // A drag on the handle; its click (a tap, Enter or Space) toggles, unless that click ends a drag.
  const from = useRef<number | null>(null), dragged = useRef(false);
  const handle = {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      from.current = e.clientY; dragged.current = false; e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (from.current === null) return;
      const dy = e.clientY - from.current;
      from.current = null;
      if (Math.abs(dy) >= 8) { dragged.current = true; apply(dy); }
    },
    onPointerCancel: () => { from.current = null; },
    onClick: () => { if (dragged.current) { dragged.current = false; return; } apply("tap"); },
  };

  // Escape closes the sheet. A menu or field that used the key itself marks it handled (defaultPrevented).
  useEffect(() => {
    if (!section) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && isSheet()) openSection(null); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [section, openSection]);

  return { size, handle };
}
