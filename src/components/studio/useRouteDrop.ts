"use client";

import { useEffect, useRef, useState } from "react";

// Files dragged from the desktop anywhere over the Studio. Listens on the window while the Studio
// is mounted and reports whether to show the drop target, and for what: "photos" or other "files"
// (kindOf; a browser that gives no item types says "files"); `onDrop` gets the dropped files.
//
// - Only a drag that carries files counts: not text, and not a drag that began in this page
//   (a photo thumbnail, selected text), which may carry "Files" in Chrome too.
// - A drop zone inside the page that takes the drag (PhotoDrop, a marker row) calls preventDefault
//   in its own React handler, which runs before this window listener: the target then hides and
//   the drop is left to that zone.
// - Dragover and drop are always prevented here, so a dropped file never makes the browser
//   navigate away to it; except text dragged into a text field, which keeps its normal drop.
// - Shown while dragenter / dragover keep coming. A dragleave only arms a short hide that the next
//   dragover cancels (moving between elements fires leave then enter), so the target holds steady
//   and goes once the drag has really left the window. Escape, drop and blur hide it at once, and
//   if dragover goes quiet (browsers repeat it while a drag is over the page) it hides too, so the
//   page is never left dimmed.

const LEAVE_MS = 150;
const QUIET_MS = 1000;

const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
const isTextField = (t: EventTarget | null) => t instanceof Element && !!t.closest("input, textarea, [contenteditable]:not([contenteditable='false'])");

export type DragKind = "files" | "photos";
// Item types are readable while dragging (names are not): some image and nothing that may be a route
// (a route's type is JSON, GPX, or none at all) reads as photos; a drop's other files are named after it.
const kindOf = (e: DragEvent): DragKind => {
  const items = Array.from(e.dataTransfer?.items ?? []).filter((i) => i.kind === "file");
  const maybeRoute = items.some((i) => !i.type || /json|gpx/.test(i.type));
  return !maybeRoute && items.some((i) => i.type.startsWith("image/")) ? "photos" : "files";
};

export function useRouteDrop(onDrop: (files: File[]) => void): DragKind | null {
  const [over, setOver] = useState<DragKind | null>(null);
  const handler = useRef(onDrop);
  useEffect(() => { handler.current = onDrop; }, [onDrop]);

  useEffect(() => {
    let fromPage = false; // the drag began in this document
    let timer = 0;
    const hide = () => { window.clearTimeout(timer); setOver(null); };
    const hideSoon = (ms: number) => { window.clearTimeout(timer); timer = window.setTimeout(hide, ms); };
    const show = (e: DragEvent) => { hideSoon(QUIET_MS); setOver(kindOf(e)); };
    const ours = (e: DragEvent) => !fromPage && hasFiles(e);
    const prevent = (e: DragEvent) => { if (hasFiles(e) || !isTextField(e.target)) e.preventDefault(); };

    const onStart = () => { fromPage = true; };
    const onEnd = () => { fromPage = false; hide(); };
    // Capture phase: a zone that stops the drop's propagation (a photo moved onto a marker row) or
    // unmounts the dragged thumbnail before its dragend bubbles must not leave `fromPage` stuck on,
    // or the next drag from the desktop would show no target.
    const onDropCapture = () => { queueMicrotask(() => { fromPage = false; }); };
    const onBlur = () => { fromPage = false; hide(); };
    const onEnter = (e: DragEvent) => {
      if (!ours(e)) return;
      e.preventDefault();
      show(e);
    };
    const onOver = (e: DragEvent) => {
      const taken = e.defaultPrevented; // a drop zone inside the page wants this drag
      prevent(e);
      if (!ours(e) || taken) { if (!fromPage) hide(); return; }
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      show(e);
    };
    const onLeave = (e: DragEvent) => { if (ours(e)) hideSoon(LEAVE_MS); };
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
      ["dragleave", onLeave as EventListener], ["drop", onDropEvent as EventListener], ["keydown", onKey as EventListener], ["blur", onBlur],
    ];
    const capture: [string, EventListener][] = [["drop", onDropCapture], ["dragend", onEnd]];
    for (const [type, fn] of on) window.addEventListener(type, fn);
    for (const [type, fn] of capture) window.addEventListener(type, fn, true);
    return () => {
      for (const [type, fn] of on) window.removeEventListener(type, fn);
      for (const [type, fn] of capture) window.removeEventListener(type, fn, true);
      window.clearTimeout(timer);
    };
  }, []);

  return over;
}
