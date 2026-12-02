"use client";

import { useEffect, useRef, useState } from "react";

// Files dragged from the desktop anywhere over the Studio. Listens on the window while the Studio
// is mounted and reports whether to show the drop target; `onDrop` gets the dropped files.
//
// - Only a drag that carries files counts: not text, and not a drag that began in this page
//   (a photo thumbnail, selected text), which may carry "Files" in Chrome too.
// - A drop zone inside the page that takes the drag (PhotoDrop, a marker row) calls preventDefault
//   in its own React handler, which runs before this window listener: the target then hides and
//   the drop is left to that zone.
// - Dragover and drop are always prevented here, so a dropped file never makes the browser
//   navigate away to it; except text dragged into a text field, which keeps its normal drop.
// - The target hides on leaving the window, on Escape, on drop, and when dragover goes quiet
//   (browsers repeat it while a drag is over the page), so the page is never left dimmed.

const QUIET_MS = 1000;

const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
const isTextField = (t: EventTarget | null) => t instanceof Element && !!t.closest("input, textarea, [contenteditable]:not([contenteditable='false'])");

export function useRouteDrop(onDrop: (files: File[]) => void): boolean {
  const [over, setOver] = useState(false);
  const handler = useRef(onDrop);
  useEffect(() => { handler.current = onDrop; }, [onDrop]);

  useEffect(() => {
    let fromPage = false; // the drag began in this document
    let depth = 0;        // dragenter minus dragleave: 0 means the drag left the window
    let quiet = 0;
    const hide = () => { window.clearTimeout(quiet); depth = 0; setOver(false); };
    const show = () => { window.clearTimeout(quiet); quiet = window.setTimeout(hide, QUIET_MS); setOver(true); };
    const ours = (e: DragEvent) => !fromPage && hasFiles(e);
    const prevent = (e: DragEvent) => { if (hasFiles(e) || !isTextField(e.target)) e.preventDefault(); };

    const onStart = () => { fromPage = true; };
    const onEnd = () => { fromPage = false; hide(); };
    const onEnter = (e: DragEvent) => {
      if (!ours(e)) return;
      depth++;
      e.preventDefault();
      show();
    };
    const onOver = (e: DragEvent) => {
      const taken = e.defaultPrevented; // a drop zone inside the page wants this drag
      prevent(e);
      if (!ours(e) || taken) { if (!fromPage) hide(); return; }
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      show();
    };
    const onLeave = (e: DragEvent) => {
      if (!ours(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) hide();
    };
    const onDropEvent = (e: DragEvent) => {
      const taken = e.defaultPrevented;
      prevent(e);
      const mine = ours(e);
      fromPage = false;
      hide();
      if (!mine || taken) return;
      handler.current(Array.from(e.dataTransfer?.files ?? []));
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") hide(); };

    const on: [string, EventListener][] = [
      ["dragstart", onStart], ["dragend", onEnd], ["dragenter", onEnter as EventListener], ["dragover", onOver as EventListener],
      ["dragleave", onLeave as EventListener], ["drop", onDropEvent as EventListener], ["keydown", onKey as EventListener], ["blur", hide],
    ];
    for (const [type, fn] of on) window.addEventListener(type, fn);
    return () => { for (const [type, fn] of on) window.removeEventListener(type, fn); window.clearTimeout(quiet); };
  }, []);

  return over;
}
