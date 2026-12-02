"use client";

import { TRIP_POI, tripPoi, type TripPoiType } from "@/lib/trip-poi";
import { hasRoute, useStudio } from "./useStudio";

// Markers: click-to-add on the map, drag a pin to move it (TripGlobe reports the move),
// and per marker its name, type and remove. Types come from TRIP_POI, the one list.
// Safety rail (protocol 9): a safety-critical type is dashed amber and says "unverified".

const TYPES = Object.keys(TRIP_POI) as TripPoiType[];

export default function MarkersSection({ onEditOnMap }: { onEditOnMap: () => void }) {
  const draft = useStudio((s) => s.draft);
  const view = useStudio((s) => s.view);
  const addMode = useStudio((s) => s.addMode);
  const selected = useStudio((s) => s.selectedMarker);
  const { patchMarker, removeMarker, selectMarker } = useStudio.getState();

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

    <ul className="st-list">
      {draft.markers.map((m, i) => {
        const critical = tripPoi(m.poiType).safetyCritical;
        return (
          <li key={i} className="st-marker" data-critical={critical} data-selected={selected === i} onFocus={() => selectMarker(i)}>
            <input value={m.label} aria-label={`Marker ${i + 1} name`} onChange={(e) => patchMarker(i, { label: e.target.value })} />
            <select value={m.poiType} aria-label={`Marker ${i + 1} type`} onChange={(e) => patchMarker(i, { poiType: e.target.value as TripPoiType })}>
              {TYPES.map((k) => <option key={k} value={k}>{TRIP_POI[k].label}</option>)}
            </select>
            <button type="button" className="st-x" onClick={() => removeMarker(i)} aria-label={`Remove marker ${i + 1}`}>✕</button>
            {critical && <em className="st-unverified" title="Shown as unverified until confirmed">unverified</em>}
          </li>
        );
      })}
    </ul>
    {draft.markers.length === 0 && <p className="st-hint">No markers — drop camp/water/POI with “Add marker”, or they come in from the file.</p>}
  </>);
}
