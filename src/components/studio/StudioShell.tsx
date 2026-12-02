"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import TripGlobe from "@/components/TripGlobe";
import type { MapRoutePoint } from "@/lib/db";
import { markerBeat } from "@/lib/reel/beats";
import { createPlayhead } from "@/lib/reel/playhead";
import { routeBlocker } from "@/lib/reel/ready";
import { REEL_DEFAULTS } from "@/lib/reel/types";
import { track } from "@/lib/telemetry";
import { useIdleReveal } from "@/lib/use-idle-reveal";
import FlybyBar from "./FlybyBar";
import ReelStage from "./ReelStage";
import { stageFor, stageStopsPlayback } from "./reel-style";
import StudioInspector from "./StudioInspector";
import StudioRail from "./StudioRail";
import StudioTimeline, { SEEK_INTO_S, type ReelInfo } from "./StudioTimeline";
import StudioTopBar from "./StudioTopBar";
import { DROP_TEXT, leftOutText, planDrop, replaceQuestion } from "./route-drop";
import { hasRoute, needsStory, useStudio, type StudioView } from "./useStudio";
import { useRouteDrop } from "./useRouteDrop";
import { useEmbedChange } from "./useEmbedChange";
import { useStudioActions } from "./useStudioActions";
import { alertsHeightRef } from "./alerts-height";

// The Studio: the trip's map full-bleed behind floating glass panels (top bar, icon
// rail, one inspector, bottom bar). State lives in useStudio; network calls in useStudioActions.
// Reel view: the 9:16 reel over the dimmed map (ReelStage) and its timeline; Fly-by view with Reel
// style on: the same reel filling the stage (reel-style.ts, `stage`). The store's `playing` is the
// flight or the reel, whichever is on the stage; any change of stage stops either (reel-style.ts; a reel
// covering the globe also bumps its stop token, so a flight never runs on underneath).
//
// Guards kept from the old Studio: unsaved-changes prompt before switching trip,
// `beforeunload` while dirty, a global error toast, LIVE warnings before delete and
// unpublish (Trips, Share), no self-revoke (Team), Stop for a running flight, and a save that would switch a live embed's film.
// A route file dropped anywhere is imported; on a trip that already has a route it asks first.

export default function StudioShell({ baseUrl, userId }: { baseUrl: string; userId: string }) {
  const draft = useStudio((s) => s.draft);
  const dirty = useStudio((s) => s.dirty);
  const error = useStudio((s) => s.error);
  const view = useStudio((s) => s.view);
  const playing = useStudio((s) => s.playing);
  const addMode = useStudio((s) => s.addMode);
  const pendingNav = useStudio((s) => s.pendingNav);
  const section = useStudio((s) => s.section);
  const opened = useStudio((s) => s.opened);
  const { setError, setPlaying, setView, addMarker, patchMarker, confirmNav, cancelNav, openSection, selectMarker } = useStudio.getState();
  const { refresh, refreshEditors, importFile } = useStudioActions();
  // The fly-by is driven by tokens TripGlobe watches: each bump starts (or stops) one flight.
  const [playToken, setPlayToken] = useState(0);
  const [stopToken, setStopToken] = useState(0);
  // Rail and inspector step back while a flight plays; pointer movement, a key, focus or Stop brings them back.
  const { revealed, wake, bind } = useIdleReveal(!playing, 2600);
  // The reel's clock: one per Studio, outside React. The reel and the timeline move it.
  const [playhead] = useState(createPlayhead);
  // What the reel last reported (length, beats, phases), tagged with the route it was built on.
  // Tagged by the route array, not by `opened`: reopening the same trip keeps its route (and the
  // reel's memoised timeline), so no new report would come and the timeline would vanish. A
  // different route means another trip or an import, and its report arrives once the reel rebuilds.
  const [ready, setReady] = useState<{ route: MapRoutePoint[][]; info: ReelInfo } | null>(null);
  const route = draft?.route, span = draft?.fly.reel?.span ?? REEL_DEFAULTS.span;
  // The reel's own test (buildTrack), so the timeline only shows for a route it can film.
  const usable = useMemo(() => !!route && routeBlocker(route, span) === null, [route, span]);
  const embedChange = useEmbedChange(); // a save that would switch a live embed's film: never silent
  const reelInfo = usable && !!route && ready?.route === route ? ready.info : null;
  const stage = stageFor(view, draft, addMode), reelOn = stage !== "globe"; // the globe, or a reel on the stage

  useEffect(() => { refresh(); refreshEditors(); }, [refresh, refreshEditors]);
  // Whatever plays belongs to its stage: a new stage (here "+ Add marker" over a playing reel too) stops it.
  const lastStage = useRef(stage);
  useEffect(() => { if (stageStopsPlayback(lastStage.current, stage) && useStudio.getState().playing) setPlaying(false); lastStage.current = stage; }, [stage, setPlaying]);

  // A route dropped on a trip that has one waits for the editor's answer: a drop is far easier to
  // make by accident than the file picker, and the trip may be live. Tied to the trip it was dropped
  // on (`opened`), so opening another trip drops the question rather than asking it of that one.
  const [pendingRoute, setPendingRoute] = useState<{ file: File; leftOut: number; openedAt: number } | null>(null);
  const askReplace = pendingRoute?.openedAt === opened ? pendingRoute : null;
  const importDropped = async (file: File, leftOut: number) => {
    const format = await importFile(file);
    if (!format) return; // importFile has shown why
    track("plot_import", { props: { format, from: "studio_drop" } });
    if (leftOut) setError(leftOutText(file.name, leftOut));
  };
  const dropping = useRouteDrop((files) => {
    const plan = planDrop(files);
    if (!plan) return;
    if ("refuse" in plan) { setError(plan.refuse); return; }
    const st = useStudio.getState();
    if (!hasRoute(st.draft)) { void importDropped(plan.route, plan.leftOut); return; }
    setError(""); // an earlier toast is not about this question
    setPendingRoute({ file: plan.route, leftOut: plan.leftOut, openedAt: st.opened });
  });

  // Warn before the tab closes with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  // A different trip starts its reel from the beginning.
  useEffect(() => { playhead.seek(0); }, [opened, playhead]);

  // Called again whenever the reel's timeline is rebuilt (a setting or marker changed).
  const onReelReady = useCallback((info: ReelInfo) => {
    const st = useStudio.getState();
    if (st.draft) setReady({ route: st.draft.route, info });
    // A change that shortens the reel can leave the playhead past its new end: park on the last frame,
    // and stop, since the reel waits there without calling onEnded.
    if (playhead.now() > info.totalS) playhead.seek(info.totalS);
    if (st.playing && stageFor(st.view, st.draft, st.addMode) !== "globe" && playhead.now() >= info.totalS) st.setPlaying(false);
  }, [playhead]);
  const onReelEnded = useCallback(() => setPlaying(false), [setPlaying]);
  // Picking the kind of day plays the reel from the start.
  const playFromStart = () => { playhead.seek(0); setPlaying(true); track("reel_play", { props: { surface: "studio" } }); };

  // Picking a marker in the list. While a reel is on the stage (Reel view, or Fly-by view with Reel style on) it also
  // shows that marker's moment: a playing reel pauses there rather than fighting its own loop. Over the globe it only selects.
  const pickMarker = (i: number) => {
    selectMarker(i);
    const b = reelOn && reelInfo ? markerBeat(reelInfo.beats, i) : undefined;
    if (!b || !reelInfo) return;
    if (playing) setPlaying(false);
    playhead.seek(Math.min(reelInfo.totalS, b.t + SEEK_INTO_S));
  };

  const stop = () => setStopToken((n) => n + 1);
  // Leaving a view ends what it was playing (the flight or the reel) and any marker placing.
  const changeView = (v: StudioView) => {
    if (v === view) return;
    if (playing) { if (view === "flyby") stop(); setPlaying(false); }
    useStudio.setState({ addMode: false });
    setView(v);
    track("trip_view_switch", { props: { view: v } });
  };

  const routed = hasRoute(draft);
  return (
    <div className={"st" + (playing && !revealed ? " is-quiet" : "")} data-panel={section ? "open" : "closed"} data-view={reelOn ? "reel" : view} data-stage={stage}
      {...bind} onKeyDown={wake} onFocus={wake}>
      <div className="st-stage">
        {draft && routed ? (
          <TripGlobe route={draft.route} markers={draft.markers} color={draft.color} fly={draft.fly}
            playToken={playToken} stopToken={stopToken + (reelOn ? 1 : 0)} editable addMode={addMode && view === "flyby"}
            onAddMarker={(ll) => addMarker({ lat: ll.lat, lng: ll.lng, label: "New marker", poiType: "other" })}
            onMoveMarker={(i, ll) => patchMarker(i, { lat: ll.lat, lng: ll.lng })} onFlyingChange={setPlaying} />
        ) : (
          <div className="st-empty">
            <span>{draft ? "Upload a GPX or GeoJSON to preview the route in 3D." : "Select a trip, or create a new one."}</span>
            <button type="button" className="st-btn" onClick={() => openSection(draft ? "route" : "trips")}>{draft ? "Open Route" : "Open Trips"}</button>
          </div>
        )}
      </div>

      {reelOn && draft && routed && (
        <ReelStage draft={draft} usable={usable} playhead={playhead} playing={playing}
          onReady={onReelReady} onEnded={onReelEnded} onStoryChosen={playFromStart} onStoryLook={() => { changeView("reel"); openSection("look"); }} />
      )}

      <StudioTopBar onView={changeView} />

      {(pendingNav || askReplace || error || embedChange) && (
        <div className="st-alerts" ref={alertsHeightRef}>
          {embedChange && section !== "share" && !(section === "look" && view === "flyby") && <div className="st-unsaved st-glass" role="alert"><span>{embedChange}</span></div>}
          {pendingNav && (
            <div className="st-unsaved st-glass" role="alertdialog" aria-label="Unsaved changes">
              <span>You have unsaved changes on this trip.</span>
              <button type="button" className="st-btn" onClick={confirmNav}>Discard changes</button>
              <button type="button" className="st-btn is-primary" onClick={cancelNav}>Keep editing</button>
            </div>
          )}
          {askReplace && (
            <div className="st-unsaved st-glass" role="alertdialog" aria-label="Replace the route">
              <span>{replaceQuestion(askReplace.file.name)}</span>
              <button type="button" className="st-btn" onClick={() => { setPendingRoute(null); void importDropped(askReplace.file, askReplace.leftOut); }}>{DROP_TEXT.replace}</button>
              <button type="button" className="st-btn is-primary" onClick={() => setPendingRoute(null)}>{DROP_TEXT.keep}</button>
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
      <StudioInspector baseUrl={baseUrl} userId={userId} reel={reelInfo} onView={changeView} onPickMarker={pickMarker} />

      {reelOn ? (
        draft && reelInfo && <StudioTimeline info={reelInfo} playhead={playhead} disabled={needsStory(draft)} />
      ) : draft && <FlybyBar draft={draft} routed={routed} playing={playing} onPlay={() => setPlayToken((n) => n + 1)} onStop={stop} />}

      {dropping && <div className="st-dropzone" role="status"><p>{DROP_TEXT.target}</p></div>}
    </div>
  );
}
