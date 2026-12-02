"use client";

import { useEffect, useState } from "react";
import TripGlobe from "@/components/TripGlobe";
import { useIdleReveal } from "@/lib/use-idle-reveal";
import StudioInspector from "./StudioInspector";
import StudioRail from "./StudioRail";
import StudioTopBar from "./StudioTopBar";
import { hasRoute, useStudio, type StudioView } from "./useStudio";
import { useStudioActions } from "./useStudioActions";

// The Studio: the trip's map full-bleed behind floating glass panels (top bar, icon
// rail, one inspector, bottom bar). State lives in useStudio; network calls in useStudioActions.
//
// Guards kept from the old Studio: unsaved-changes prompt before switching trip,
// `beforeunload` while dirty, a global error toast, LIVE warnings before delete and
// unpublish (Trips, Share), no self-revoke (Team), and Stop for a running flight.

const km = (m: number) => (m / 1000).toFixed(1);

export default function StudioShell({ baseUrl, userId }: { baseUrl: string; userId: string }) {
  const draft = useStudio((s) => s.draft);
  const dirty = useStudio((s) => s.dirty);
  const error = useStudio((s) => s.error);
  const view = useStudio((s) => s.view);
  const playing = useStudio((s) => s.playing);
  const addMode = useStudio((s) => s.addMode);
  const pendingNav = useStudio((s) => s.pendingNav);
  const section = useStudio((s) => s.section);
  const { setError, setPlaying, setView, addMarker, patchMarker, confirmNav, cancelNav, openSection } = useStudio.getState();
  const { refresh, refreshEditors } = useStudioActions();
  // The fly-by is driven by tokens TripGlobe watches: each bump starts (or stops) one flight.
  const [playToken, setPlayToken] = useState(0);
  const [stopToken, setStopToken] = useState(0);
  // Rail and inspector step back while a flight plays; pointer movement, a key, focus or Stop brings them back.
  const { revealed, wake, bind } = useIdleReveal(!playing, 2600);

  useEffect(() => { refresh(); refreshEditors(); }, [refresh, refreshEditors]);

  // Warn before the tab closes with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const stop = () => setStopToken((n) => n + 1);
  // The reel has no fly-by controls, so leaving Fly-by ends a running flight.
  const changeView = (v: StudioView) => { if (v !== "flyby" && playing) stop(); setView(v); };

  const routed = hasRoute(draft);
  return (
    <div className={"st" + (playing && !revealed ? " is-quiet" : "")} data-panel={section ? "open" : "closed"}
      {...bind} onKeyDown={wake} onFocus={wake}>
      <div className="st-stage">
        {draft && routed ? (
          <TripGlobe route={draft.route} markers={draft.markers} color={draft.color} fly={draft.fly}
            playToken={playToken} stopToken={stopToken} editable addMode={addMode}
            onAddMarker={(ll) => addMarker({ lat: ll.lat, lng: ll.lng, label: "New marker", poiType: "other" })}
            onMoveMarker={(i, ll) => patchMarker(i, { lat: ll.lat, lng: ll.lng })} onFlyingChange={setPlaying} />
        ) : (
          <div className="st-empty">
            <span>{draft ? "Upload a GPX or GeoJSON to preview the route in 3D." : "Select a trip, or create a new one."}</span>
            <button type="button" className="st-btn" onClick={() => openSection(draft ? "route" : "trips")}>{draft ? "Open Route" : "Open Trips"}</button>
          </div>
        )}
      </div>

      <StudioTopBar onView={changeView} />

      {(pendingNav || error) && (
        <div className="st-alerts">
          {pendingNav && (
            <div className="st-unsaved st-glass" role="alertdialog" aria-label="Unsaved changes">
              <span>You have unsaved changes on this trip.</span>
              <button type="button" className="st-btn" onClick={confirmNav}>Discard changes</button>
              <button type="button" className="st-btn is-primary" onClick={cancelNav}>Keep editing</button>
            </div>
          )}
          {error && (
            <div className="st-toast st-glass" role="alert">
              <span>{error}</span>
              <button type="button" onClick={() => setError("")} aria-label="Dismiss">✕</button>
            </div>
          )}
        </div>
      )}

      <StudioRail />
      <StudioInspector baseUrl={baseUrl} userId={userId} />

      {view === "reel" ? (
        <div className="st-reel-soon st-glass" role="status">Reel view arrives in the next step</div>
      ) : draft && (
        <footer className="st-bottom st-glass">
          {playing
            ? <button type="button" className="st-play" onClick={stop}>■ Stop</button>
            : <button type="button" className="st-play is-go" disabled={!routed} onClick={() => setPlayToken((n) => n + 1)}>▶ Fly the trail</button>}
          {routed && (
            <span className="st-figures">
              {km(draft.distanceM)} km · +{Math.round(draft.gainM)} m{draft.summitM != null ? ` · ${draft.summitM.toLocaleString()} m` : ""}
            </span>
          )}
        </footer>
      )}
    </div>
  );
}
