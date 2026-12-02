"use client";

import type { DragEvent } from "react";
import { MAX_PHOTOS_PER_MARKER } from "@/lib/reel/types";
import { tripPoi } from "@/lib/trip-poi";
import PhotoDrop from "./PhotoDrop";
import { useStudio, type PhotoFrom } from "./useStudio";

// A marker's photos (inside its open row) and the Unplaced tray (under the list). Every move has
// two ways in: drag and drop, and buttons or a select for keyboard and touch. Remove drops the
// URL only; the file stays in storage. All of it goes through the store, so it is unsaved until Save.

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

/** Move a photo onto marker `to`; a full marker says so in the toast instead of losing it. */
export function movePhotoTo(from: PhotoFrom, to: number, at?: number) {
  const st = useStudio.getState();
  if (!st.movePhoto(from, to, at)) st.setError(`That marker already has ${MAX_PHOTOS_PER_MARKER} photos, the most one can hold.`);
}

const nameOf = (m: { label: string; poiType: string }) => m.label.trim() || tripPoi(m.poiType).label;

export default function MarkerPhotos({ i }: { i: number }) {
  const m = useStudio((s) => s.draft?.markers[i]);
  const removePhoto = useStudio((s) => s.removePhoto);
  if (!m) return null;
  const photos = m.photos ?? [], n = photos.length, name = nameOf(m);

  return (
    <div className="st-photos">
      {n > 0 && (
        <ul className="st-thumbs" aria-label={`Photos of ${name}`}>
          {photos.map((url, j) => {
            const label = `${name}, photo ${j + 1} of ${n}`, from = { marker: i, index: j };
            return (
              <li key={`${j}-${url}`} className="st-thumb" draggable onDragStart={(e) => dragPhoto(e, from)}
                onDragOver={(e) => { if (isPhotoDrag(e)) e.preventDefault(); }}
                onDrop={(e) => {
                  const f = droppedPhoto(e);
                  if (!f) return;
                  e.preventDefault(); e.stopPropagation(); // the row under it would add it at the end instead
                  movePhotoTo(f, i, j);
                }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- storage URLs of any size, shown as small thumbnails */}
                <img src={url} alt={label} loading="lazy" draggable={false} />
                <span className="st-thumb-tools">
                  <button type="button" disabled={j === 0} aria-label={`Move ${label} earlier`} onClick={() => movePhotoTo(from, i, j - 1)}>‹</button>
                  <button type="button" disabled={j === n - 1} aria-label={`Move ${label} later`} onClick={() => movePhotoTo(from, i, j + 1)}>›</button>
                  <button type="button" className="is-remove" aria-label={`Remove ${label}`} onClick={() => removePhoto(from)}>✕</button>
                </span>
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

/** Photos with no place on the route yet. Each can be dragged onto a marker row, sent to one with the select, or removed. */
export function UnplacedTray() {
  const tray = useStudio((s) => s.draft?.fly.reel?.unplacedPhotos);
  const markers = useStudio((s) => s.draft?.markers);
  const removePhoto = useStudio((s) => s.removePhoto);
  if (!tray?.length || !markers) return null;
  const n = tray.length;

  return (
    <section className="st-tray" aria-label="Unplaced photos">
      <h3>Unplaced <span>{n}</span></h3>
      <p className="st-hint">No position on the route. Drag each onto a marker, or pick one.</p>
      <ul className="st-list">
        {tray.map((url, k) => {
          const label = `Unplaced photo ${k + 1} of ${n}`;
          return (
            <li key={`${k}-${url}`} className="st-tray-item" draggable onDragStart={(e) => dragPhoto(e, { tray: k })}>
              <span className="st-thumb">
                {/* eslint-disable-next-line @next/next/no-img-element -- storage URLs of any size, shown as small thumbnails */}
                <img src={url} alt={label} loading="lazy" draggable={false} />
              </span>
              <select aria-label={`Move ${label} to a marker`} value="" disabled={!markers.length}
                onChange={(e) => { if (e.target.value !== "") movePhotoTo({ tray: k }, Number(e.target.value)); }}>
                <option value="">{markers.length ? "Move to…" : "Add a marker first"}</option>
                {markers.map((m, i) => (
                  <option key={i} value={i} disabled={(m.photos?.length ?? 0) >= MAX_PHOTOS_PER_MARKER}>{i + 1}. {nameOf(m)}</option>
                ))}
              </select>
              <button type="button" className="st-x" aria-label={`Remove ${label}`} onClick={() => removePhoto({ tray: k })}>✕</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
