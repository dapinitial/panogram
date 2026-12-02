"use client";

import { useRef } from "react";
import { at, dragPhoto, keysOf, MoveTo, refocus } from "./MarkerPhotos";
import { usePhotoJobs } from "./photo-jobs";
import PhotoLink, { LinkMark } from "./PhotoLink";
import { useHere } from "./useAddHere";
import { useStudio } from "./useStudio";

// Photos with no place on the route yet, under the Markers list. Never a dead end: each can be placed
// where the film is now ("Place here", while a reel is on the stage), on the map ("Place on the map":
// the next click), dragged onto a marker row, the timeline or the film, sent to a marker with Move to…
// (when the trip has markers), or removed. Its link and its kept file go wherever it goes.

export default function UnplacedTray() {
  const tray = useStudio((s) => s.draft?.fly.reel?.unplacedPhotos);
  const removePhoto = useStudio((s) => s.removePhoto);
  const placing = usePhotoJobs((s) => s.placing?.url);
  const here = useHere(), film = !!here?.canPlace;
  const box = useRef<HTMLElement>(null);
  if (!tray?.length) return null;
  const n = tray.length, keys = keysOf(tray);

  return (
    <section className="st-tray" aria-label="Unplaced photos" ref={box}>
      <h3>Unplaced <span>{n}</span></h3>
      <p className="st-hint">{film
        ? "No position on the route. Place each where the film is now, click the map to place it, or drag it onto a marker or the timeline."
        : "No position on the route. Click the map to place each, or drag it onto a marker."}</p>
      <ul className="st-list">
        {tray.map((url, k) => {
          const label = `Unplaced photo ${k + 1} of ${n}`, key = keys[k], next = keys[k + 1], prev = keys[k - 1];
          const waiting = placing === url;
          return (
            <li key={key} data-photo={key} className="st-tray-item" draggable onDragStart={(e) => dragPhoto(e, { tray: k })}>
              <span className="st-thumb">
                {/* eslint-disable-next-line @next/next/no-img-element -- storage URLs of any size, shown as small thumbnails */}
                <img src={url} alt={label} loading="lazy" draggable={false} />
                <LinkMark url={url} />
              </span>
              <div className="st-tray-acts">
                {film && <button type="button" className="st-btn" data-act="here" aria-label={`Place ${label} where the film is now`}
                  onClick={() => { here?.placeHere({ tray: k }); refocus(box.current?.closest("aside") ?? null, [at(next, "here"), at(prev, "here"), ".st-marker-pick[aria-expanded=\"true\"]", ".st-add-photos, .st-btn"]); }}>Place here</button>}
                <button type="button" className={"st-btn" + (waiting ? " is-primary" : "")} aria-pressed={waiting} aria-label={`Place ${label} on the map`}
                  onClick={() => { if (waiting) { usePhotoJobs.setState({ placing: null }); useStudio.setState({ addMode: false }); } else here?.placeOnMap(url); }}>
                  {waiting ? "Click the map…" : "Place on the map"}
                </button>
                <MoveTo from={{ tray: k }} label={label} onMoved={() => refocus(box.current, [at(key, "move-to"), at(next, "move-to"), at(prev, "move-to")])} />
                <PhotoLink url={url} label={label} />
              </div>
              <button type="button" className="st-x" data-act="remove" aria-label={`Remove ${label}`}
                onClick={() => { removePhoto({ tray: k }); refocus(box.current, [at(next, "remove"), at(prev, "remove")]); }}>✕</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
