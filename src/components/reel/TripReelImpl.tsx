"use client";

// The reel's map lifecycle and its one animation loop. Every instant is timeline.frame(t);
// this file only decides which t to show and hands the frame to the map, the pins and the
// overlay. Playing, scrubbing and frame-by-frame export all go through the same paint.
import { useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { BRAND } from "@/lib/brand";
import { distanceM } from "@/lib/geo";
import { ON_ROUTE_M } from "@/lib/reel/beats";
import { drawnLinks } from "@/lib/reel/photo-links";
import { createPlayhead } from "@/lib/reel/playhead";
import { buildTimeline } from "@/lib/reel/timeline";
import { buildTrack } from "@/lib/reel/track";
import { REEL_DEFAULTS } from "@/lib/reel/types";
import { installExport } from "./reel-export";
import { cameraFor, createPaintContext, paintFrame, reelStyle, setRouteColor, setWeather } from "./reel-map";
import ReelOverlay, { type ReelOverlayHandle } from "./ReelOverlay";
import { createBeatPins, createPeakPins, type ReelPins } from "./ReelPins";
import type { TripReelProps } from "./TripReel";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
const DEFAULT_COLOR = "#c8ff5c"; // the brand lime, when a trip has no colour
const PRELOAD_POSES = 16;

export default function TripReelImpl(props: TripReelProps) {
  const { route, markers, config, mode } = props;
  const color = props.color || DEFAULT_COLOR;
  const span = config.span ?? REEL_DEFAULTS.span;
  const placeholders = mode === "studio" && !!props.showPlaceholderCards;
  const track = useMemo(() => buildTrack(route, span), [route, span]), flyPitch = config.camera === "flyby" ? props.flyPitch : undefined; // the angle moves only the Fly-by camera
  const timeline = useMemo(() => (track ? buildTimeline({ track, markers, config, flyPitch, placeholderCards: placeholders }) : null), [track, markers, config, flyPitch, placeholders]);

  const [ownPlayhead] = useState(createPlayhead);
  const playhead = props.playhead ?? ownPlayhead;
  // Embed: reduced motion, or a trip set not to auto-play, waits on the title frame with the play mark.
  const [waits] = useState(() => props.autoplay === false || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [selfPlaying, setSelfPlaying] = useState(mode === "embed" && !waits);
  const playing = mode === "studio" ? !!props.playing : mode === "embed" && selfPlaying;
  const [covered, setCovered] = useState(mode !== "export"); // lifts once the first frame's tiles are in
  const [loadedMap, setLoadedMap] = useState<mapboxgl.Map | null>(null);
  // The map that is alive now. When a new route rebuilds the map, effects below still see the
  // removed map in `loadedMap` for one commit; touching it then throws, so they check this first.
  const liveMap = useRef<mapboxgl.Map | null>(null);
  const [err, setErr] = useState("");

  const box = useRef<HTMLDivElement>(null), frameEl = useRef<HTMLDivElement>(null);
  const overlay = useRef<ReelOverlayHandle>(null), beatPins = useRef<ReelPins | null>(null);
  const ctx = useRef(createPaintContext(true));
  const dirty = useRef(true); // repaint the current instant even though t has not moved
  const timelineRef = useRef(timeline); useEffect(() => { timelineRef.current = timeline; dirty.current = true; }, [timeline]);
  const playheadRef = useRef(playhead); useEffect(() => { playheadRef.current = playhead; dirty.current = true; }, [playhead]);
  const playingRef = useRef(playing); useEffect(() => { playingRef.current = playing; }, [playing]);
  const colorRef = useRef(color); useEffect(() => { colorRef.current = color; }, [color]);
  const onEndedRef = useRef(props.onEnded); useEffect(() => { onEndedRef.current = props.onEnded; });
  const onReadyRef = useRef(props.onReady); useEffect(() => { onReadyRef.current = props.onReady; });
  const headlamps = config.headlamps ?? REEL_DEFAULTS.headlamps;
  // Photo links are drawn only where a viewer can click (never in export), and only valid ones: none, no link at all.
  const links = useMemo(() => (mode === "export" ? undefined : drawnLinks(config.photoLinks)), [mode, config.photoLinks]);
  useEffect(() => { ctx.current.headlamps = headlamps; dirty.current = true; }, [headlamps]);

  useEffect(() => {
    if (timeline) onReadyRef.current?.({ totalS: timeline.totalS, beats: timeline.beats, phases: timeline.phases, frame: timeline.frame });
  }, [timeline]);

  useEffect(() => {
    if (!track || !box.current || !TOKEN) return;
    mapboxgl.accessToken = TOKEN;
    // A new map starts on the style's defaults, so the sky must be set again even at the same tod.
    ctx.current.lastTod = ctx.current.lastLight = -1;
    const exportMode = mode === "export";
    const start = track.points[0];
    const map = new mapboxgl.Map({
      container: box.current, style: reelStyle(track, colorRef.current, exportMode ? 0 : 250),
      center: [start.lng, start.lat], zoom: 12, pitch: 60, maxPitch: 85,
      projection: { name: "globe" }, interactive: false, fadeDuration: 0,
    });
    map.on("error", (e) => {
      const status = (e as { error?: { status?: number } }).error?.status;
      if (status === 401 || status === 403) setErr("Mapbox rejected the token for this origin.");
      else console.warn("[reel]", (e as { error?: unknown }).error);
    });
    map.on("resize", () => { dirty.current = true; });
    // Mapbox follows the window only; the Studio's frame also changes size on its own (a phone's sheet opening).
    const sized = new ResizeObserver(() => map.resize());
    sized.observe(box.current);

    let ready = false, warmed = exportMode, dead = false, raf = 0, last = 0, painted = NaN, wasPlaying = false, warned = false;
    const peaks = createPeakPins(map, track.points.reduce((a, b) => (b.eleM > a.eleM ? b : a)));
    const paint = (t: number) => {
      const tl = timelineRef.current;
      if (!ready || !tl) return;
      const el = frameEl.current; ctx.current.heightPx = el?.clientHeight || 800; ctx.current.widthPx = el?.clientWidth || 450; // read each paint: a resize reframes
      const f = tl.frame(t);
      paintFrame(map, f, ctx.current);
      overlay.current?.paint(f); beatPins.current?.paint(f); peaks.paint(f); // overlay first: pins keep clear of its caption
      painted = t; dirty.current = false;
    };
    const tick = (now: number) => {
      // Asked for first, so an exception while painting cannot stop the film for good.
      raf = requestAnimationFrame(tick);
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      const tl = timelineRef.current, ph = playheadRef.current;
      const playingNow = warmed && playingRef.current && !!tl;
      if (playingNow && tl) {
        if (ph.now() >= tl.totalS) {
          // Parked on the last frame: a fresh press of play starts over; still "playing" after
          // the end (the Studio has not stopped yet) waits there without firing onEnded again.
          if (!wasPlaying) ph.seek(0);
        } else {
          const next = ph.now() + dt;
          if (next >= tl.totalS) {
            // Crossing the end, once: embed loops, the Studio holds on the last frame.
            ph.seek(mode === "embed" ? next % tl.totalS : tl.totalS);
            onEndedRef.current?.();
          } else ph.seek(next);
        }
      }
      wasPlaying = playingNow;
      try {
        if (ph.now() !== painted || dirty.current) paint(ph.now());
      } catch (e) {
        if (!warned) { warned = true; console.warn("[reel] paint", e); } // once, not every frame; it tries again when time moves
        painted = ph.now(); dirty.current = false; // not again every frame for the same instant
      }
    };
    // Mapbox's own "idle", or the timeout: a slow tile must not hold the film forever.
    const settle = (ms: number) => new Promise<void>((res) => {
      let done = false;
      const fin = () => { if (!done) { done = true; res(); } };
      map.once("idle", fin); setTimeout(fin, ms);
    });
    // The cover lifts once the FIRST frame's tiles are in; the rest of the reel is then fetched
    // silently (preloadOnly: load what a camera needs without moving the view), so tiles do not
    // arrive as visible squares once the camera moves.
    const warmUp = async () => {
      await settle(5000);
      if (dead) return;
      warmed = true; last = 0;
      setCovered(false);
      for (let i = 0; i <= PRELOAD_POSES && !dead; i++) {
        const tl = timelineRef.current;
        if (!tl) break;
        try { map.jumpTo({ ...cameraFor(tl.frame((i / PRELOAD_POSES) * tl.totalS).camera, ctx.current.heightPx, ctx.current.widthPx), preloadOnly: true }); }
        catch (e) { console.warn("[reel] preload", e); }
        await new Promise((r) => setTimeout(r, 200));
      }
    };
    const loaded = new Promise<void>((res) => map.on("load", () => {
      ready = true;
      liveMap.current = map;
      setLoadedMap(map);
      if (mode === "embed" && waits) playheadRef.current.seek(timelineRef.current?.phases.find((p) => p.label === "Title")?.t ?? 0);
      paint(playheadRef.current.now());
      raf = requestAnimationFrame(tick);
      if (!exportMode) void warmUp();
      res();
    }));

    // Export: draw the instant t and resolve once its tiles are in and it has painted.
    const unExport = exportMode ? installExport({ loaded, dead: () => dead, playhead: () => playheadRef.current, timeline: () => timelineRef.current,
      paint, settle, ready: () => overlay.current?.ready() }) : null;

    return () => {
      dead = true; cancelAnimationFrame(raf); sized.disconnect();
      peaks.remove(); beatPins.current?.remove(); beatPins.current = null;
      unExport?.();
      liveMap.current = null; setLoadedMap(null);
      if (!exportMode) setCovered(true); // a rebuilt map lifts its own cover again
      map.remove();
    };
  }, [track, mode, waits]);

  // Pins follow the beats, which change with every Studio edit.
  useEffect(() => {
    if (!loadedMap || loadedMap !== liveMap.current || !timeline) return;
    const pins = createBeatPins(loadedMap, timeline.beats);
    beatPins.current = pins; dirty.current = true;
    return () => { pins.remove(); if (beatPins.current === pins) beatPins.current = null; };
  }, [loadedMap, timeline]);

  // Not gated on isStyleLoaded(): that is false whenever a source is mid-update, all through playback.
  useEffect(() => { if (loadedMap && loadedMap === liveMap.current) setWeather(loadedMap, config.weather); }, [loadedMap, config.weather]);
  useEffect(() => { if (loadedMap && loadedMap === liveMap.current) { setRouteColor(loadedMap, color); dirty.current = true; } }, [loadedMap, color]);

  if (!track || !timeline) return <div className="reel reel-unavailable"><p>This route has no elevation data, so it can&apos;t play as a reel.</p></div>;
  if (!TOKEN) return <div className="reel"><p className="reel-note">3D needs a Mapbox key (NEXT_PUBLIC_MAPBOX_TOKEN).</p></div>;

  const top = track.points.reduce((a, b) => (b.eleM > a.eleM ? b : a));
  const summitMarked = markers.some((m) => m.poiType === "summit" && distanceM(m.lat, m.lng, top.lat, top.lng) <= ON_ROUTE_M);
  const embed = mode === "embed";
  const toggle = () => setSelfPlaying((p) => !p);
  // A photo's link opened: the film pauses (the embed's own clock, or the Studio's).
  const linkOpened = () => { if (embed) setSelfPlaying(false); else props.onLinkOpen?.(); };
  // In embed the whole frame is the play / pause control, by pointer and by keyboard.
  const control = embed ? {
    role: "button", tabIndex: 0, "aria-label": selfPlaying ? "Pause the reel" : "Play the reel", onClick: toggle,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } },
  } : {};
  return (
    <div ref={frameEl} className={`reel reel--${mode}`} style={{ "--reel-accent": color } as React.CSSProperties} {...control}>
      <div className="reel-map" ref={box} />
      <ReelOverlay ref={overlay} track={track} title={props.title} region={props.region} kicker={config.kicker?.trim() ?? ""}
        units={config.units ?? REEL_DEFAULTS.units} topWord={summitMarked ? "Summit" : "High point"} oneWay={span !== "full"}
        logoUrl={BRAND.logoUrl} logoMotionUrl={mode === "export" ? "" : BRAND.logoMotionUrl} covered={covered && !err} confetti={config.confetti ?? REEL_DEFAULTS.confetti} steppable={mode !== "export" && !playing}
        links={links} onAddPhoto={mode === "studio" ? props.onAddPhoto : undefined} onLinkOpen={linkOpened} />
      {embed && !selfPlaying && !covered && <span className="reel-play" aria-hidden="true"><span>▶</span></span>}
      {err && <p className="reel-note">{err}</p>}
    </div>
  );
}
