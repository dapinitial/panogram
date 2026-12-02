"use client";

import { useRef, useState, type DragEvent } from "react";
import { pinLabelParts } from "@/lib/pin-label";
import { MAX_PHOTOS_PER_MARKER } from "@/lib/reel/types";
import { tripPoi } from "@/lib/trip-poi";
import PhotoDrop from "./PhotoDrop";
import PhotoLink, { LinkMark } from "./PhotoLink";
import { useStudio, type PhotoFrom, type PhotoTo } from "./useStudio";

// A marker's photos (inside its open row); the Unplaced tray is UnplacedTray.tsx. Every move has
// two ways in: drag and drop, and buttons plus Move to… for keyboard and touch. Remove drops the
// URL only: an uploaded file stays in storage, and a file kept on this computer until Save is let go
// (pending-photos.ts). All of it goes through the store, so it is unsaved until Save.
// Each photo has its optional link (PhotoLink).

const DRAG_TYPE = "application/x-st-photo";

export function dragPhoto(e: DragEvent, from: PhotoFrom) {
  e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(from));
  e.dataTransfer.effectAllowed = "move";
}
/** True while a photo (not a file from the desktop) is dragged: only types are readable before the drop. */
export const isPhotoDrag = (e: DragEvent) => e.dataTransfer.types.includes(DRAG_TYPE);
export function droppedPhoto(e: DragEvent): PhotoFrom | null {
  try { return JSON.parse(e.dataTransfer.getData(DRAG_TYPE)) as PhotoFrom; } catch { return null; }
}

/** Move a photo onto marker `to` or back to Unplaced; a full marker says so in the toast instead of losing it. */
export function movePhotoTo(from: PhotoFrom, to: PhotoTo, at?: number) {
  const st = useStudio.getState();
  if (!st.movePhoto(from, to, at) && to !== "tray") st.setError(`That marker already has ${MAX_PHOTOS_PER_MARKER} photos, the most one can hold.`);
}

const nameOf = (m: { label: string; poiType: string }) => m.label.trim() || tripPoi(m.poiType).label;
// Safety rail (protocol 9): a safety-critical marker is named "… · unverified" here too, in the map pins' words.
const optionName = (m: { label: string; poiType: string }) => pinLabelParts(nameOf(m), tripPoi(m.poiType).safetyCritical).title;

/** A stable key per photo: its URL, plus how many times it came earlier in the list (the same file can be added twice). */
export function keysOf(urls: string[]): string[] {
  const seen = new Map<string, number>();
  return urls.map((u) => { const n = seen.get(u) ?? 0; seen.set(u, n + 1); return `${u}#${n}`; });
}
export const at = (key: string | undefined, act: string) => key === undefined ? null : `[data-photo="${CSS.escape(key)}"] [data-act="${act}"]`;
/** After a move or remove the list re-renders: put focus on the first of these that is there and enabled. */
export function refocus(box: HTMLElement | null, selectors: (string | null)[]) {
  requestAnimationFrame(() => {
    for (const sel of selectors) {
      const el = sel ? box?.querySelector<HTMLElement>(sel) : null;
      if (el && !(el as HTMLButtonElement).disabled) { el.focus(); return; }
    }
  });
}

/**
 * Where to send one photo: a select, then a Move button, so arrow keys on a closed select never move it.
 * Lists every other marker (full ones disabled) and, for a photo on a marker, Unplaced. With nowhere to
 * move it (a tray photo on a trip with no markers) it is not shown: the tray's own buttons place it.
 */
export function MoveTo({ from, label, here, onMoved }: { from: PhotoFrom; label: string; here?: number; onMoved: () => void }) {
  const markers = useStudio((s) => s.draft?.markers);
  const [to, setTo] = useState("");
  if (!markers) return null;
  const toTray = here !== undefined;
  if (!toTray && !markers.length) return null;
  return (
    <span className="st-move">
      <select aria-label={`Where to move ${label}`} value={to} data-act="move-to" onChange={(e) => setTo(e.target.value)}>
        <option value="">Move to…</option>
        {markers.map((m, i) => i === here ? null : (
          <option key={i} value={i} disabled={(m.photos?.length ?? 0) >= MAX_PHOTOS_PER_MARKER}>{i + 1}. {optionName(m)}</option>
        ))}
        {toTray && <option value="tray">Unplaced</option>}
      </select>
      <button type="button" disabled={to === ""} aria-label={`Move ${label}`}
        onClick={() => { setTo(""); movePhotoTo(from, to === "tray" ? "tray" : Number(to)); onMoved(); }}>Move</button>
    </span>
  );
}

export default function MarkerPhotos({ i }: { i: number }) {
  const m = useStudio((s) => s.draft?.markers[i]);
  const removePhoto = useStudio((s) => s.removePhoto);
  const box = useRef<HTMLDivElement>(null);
  if (!m) return null;
  const photos = m.photos ?? [], n = photos.length, name = nameOf(m), keys = keysOf(photos);
  const addButton = ".st-drop button";

  return (
    <div className="st-photos" ref={box}>
      {n > 0 && (
        <ul className="st-thumbs" aria-label={`Photos of ${name}`}>
          {photos.map((url, j) => {
            const label = `${name}, photo ${j + 1} of ${n}`, from = { marker: i, index: j };
            const key = keys[j], next = keys[j + 1], prev = keys[j - 1];
            return (
              <li key={key} data-photo={key} className="st-thumb-item" draggable onDragStart={(e) => dragPhoto(e, from)}
                onDragOver={(e) => { if (isPhotoDrag(e)) e.preventDefault(); }}
                onDrop={(e) => {
                  const f = droppedPhoto(e);
                  if (!f) return;
                  e.preventDefault(); e.stopPropagation(); // the row under it would add it at the end instead
                  movePhotoTo(f, i, j);
                }}>
                <span className="st-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element -- storage URLs of any size, shown as small thumbnails */}
                  <img src={url} alt={label} loading="lazy" draggable={false} />
                  <LinkMark url={url} />
                  <span className="st-thumb-tools">
                    <button type="button" data-act="earlier" disabled={j === 0} aria-label={`Move ${label} earlier`}
                      onClick={() => { movePhotoTo(from, i, j - 1); refocus(box.current, [at(key, "earlier"), at(key, "later")]); }}>‹</button>
                    <button type="button" data-act="later" disabled={j === n - 1} aria-label={`Move ${label} later`}
                      onClick={() => { movePhotoTo(from, i, j + 1); refocus(box.current, [at(key, "later"), at(key, "earlier")]); }}>›</button>
                    <button type="button" data-act="remove" className="is-remove" aria-label={`Remove ${label}`}
                      onClick={() => { removePhoto(from); refocus(box.current, [at(next, "remove"), at(prev, "remove"), addButton]); }}>✕</button>
                  </span>
                </span>
                <MoveTo from={from} label={label} here={i} onMoved={() => refocus(box.current, [at(key, "move-to"), at(next, "move-to"), at(prev, "move-to"), addButton])} />
                <PhotoLink url={url} label={label} />
              </li>
            );
          })}
        </ul>
      )}
      {n >= MAX_PHOTOS_PER_MARKER
        ? <p className="st-hint">{MAX_PHOTOS_PER_MARKER} photos, the most a marker holds.</p>
        : <PhotoDrop marker={i} />}
    </div>
  );
}
