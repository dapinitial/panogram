"use client";

import { useMemo, type DragEvent } from "react";
import { ON_ROUTE_M } from "@/lib/reel/beats";
import { buildTrack, nearestOnTrack } from "@/lib/reel/track";
import { REEL_DEFAULTS } from "@/lib/reel/types";
import { droppedPhoto, isPhotoDrag, movePhotoTo } from "./MarkerPhotos";
import MarkerRow from "./MarkerRow";
import PendingNote from "./PendingNote";
import PhotoDrop from "./PhotoDrop";
import UnplacedTray from "./UnplacedTray";
import { hasRoute, useStudio } from "./useStudio";

// Markers: click-to-add on the map, drag a pin to move it (TripGlobe reports the move), and
// the list of markers, each one of the reel's beats (MarkerRow edits one). `onPick` selects a
// marker; while a reel is on the stage (Reel view, or Fly-by view with Reel style on) the shell
// also moves the playhead to it. Placing markers shows the globe, since that is where they go.

type Props = { onEditOnMap: () => void; onPick: (i: number) => void };

// A photo dragged over the list lands on the marker row under the pointer (rows stay unaware of it).
const rowAt = (e: DragEvent<HTMLUListElement>) => {
  const li = (e.target as Element).closest?.("li.st-marker");
  return li ? { li, i: Array.prototype.indexOf.call(e.currentTarget.children, li) as number } : null;
};
const unmark = (ul: HTMLElement) => ul.querySelectorAll(".is-drop").forEach((el) => el.classList.remove("is-drop"));

export default function MarkersSection({ onEditOnMap, onPick }: Props) {
  const draft = useStudio((s) => s.draft);
  const view = useStudio((s) => s.view);
  const addMode = useStudio((s) => s.addMode);
  const selected = useStudio((s) => s.selectedMarker);
  const opened = useStudio((s) => s.opened);
  const route = draft?.route, markers = draft?.markers;
  const span = draft?.fly.reel?.span ?? REEL_DEFAULTS.span;
  // The reel's own test (beats.ts): farther than ON_ROUTE_M from its track, a marker is a landmark.
  // No track (a route the reel cannot film) means no note.
  const reelTrack = useMemo(() => (route ? buildTrack(route, span) : null), [route, span]);
  const offRoute = useMemo(
    () => (markers ?? []).map((m) => !!reelTrack && nearestOnTrack(reelTrack, m.lat, m.lng).distM > ON_ROUTE_M),
    [markers, reelTrack],
  );

  if (!draft || !hasRoute(draft)) return <p className="st-hint">Upload a route first, then drop markers on it.</p>;

  return (<>
    {view === "reel" ? (<>
      {/* The reel's map is a film, not an editor: markers are placed and dragged on the Fly-by map. */}
      <p className="st-hint">Markers are placed on the Fly-by map.</p>
      <button type="button" className="st-btn" onClick={onEditOnMap}>Edit on map</button>
    </>) : (<>
      <p className="st-hint">Drag a pin on the map to move it.</p>
      <button type="button" className={"st-btn" + (addMode ? " is-primary" : "")} aria-pressed={addMode}
        onClick={() => useStudio.setState({ addMode: !addMode })}>{addMode ? "Click the map…" : "+ Add marker"}</button>
    </>)}

    {/* Keyed on the opened trip: an add still resizing never shows its progress on another trip. */}
    <PhotoDrop key={opened} />
    <PendingNote />

    <ul className="st-list"
      onDragOver={(e) => { const r = isPhotoDrag(e) ? rowAt(e) : null; if (!r) return; e.preventDefault(); unmark(e.currentTarget); r.li.classList.add("is-drop"); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) unmark(e.currentTarget); }}
      onDrop={(e) => { unmark(e.currentTarget); const r = rowAt(e), f = droppedPhoto(e); if (!r || r.i < 0 || !f) return; e.preventDefault(); movePhotoTo(f, r.i); }}>
      {/* Keyed on the opened trip too, so no row's typing state carries over to another trip. */}
      {draft.markers.map((m, i) => (
        <MarkerRow key={`${opened}-${i}`} m={m} i={i} selected={selected === i} offRoute={offRoute[i] ?? false} onPick={onPick} />
      ))}
    </ul>
    {draft.markers.length === 0 && <p className="st-hint">No markers — drop camp/water/POI with “Add marker”, or they come in from the file.</p>}
    <UnplacedTray />
  </>);
}
