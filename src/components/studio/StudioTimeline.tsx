"use client";

import { useEffect, useRef } from "react";
import type { Playhead } from "@/lib/reel/playhead";
import { LONG_REEL_S } from "@/lib/reel/timeline";
import type { Timeline } from "@/lib/reel/types";
import { track } from "@/lib/telemetry";
import { useStudio } from "./useStudio";

// The Reel view's bottom bar: play / pause, the time,
// and a track that scrubs by pointer and by keys (← → one second, Home / End) with a tick per
// beat and the phases below. The ticks are buttons in a layer over the slider, not inside it:
// a slider's children are presentational, so ticks inside it would be hidden from screen readers.
// The playhead lives outside React; this bar follows it by subscription, so nothing here
// re-renders while the reel plays.

export type ReelInfo = { totalS: number; beats: Timeline["beats"]; phases: Timeline["phases"] };
type TimedBeat = ReelInfo["beats"][number];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** A jump to a beat lands this far past it, so its label and caption are already showing. */
export const SEEK_INTO_S = 0.6;
export const clock = (s: number) => { const w = Math.floor(s); return `${Math.floor(w / 60)}:${String(w % 60).padStart(2, "0")}`; };
// Automatic captions carry their figure after " · "; the tick's label keeps the words only.
const short = (b: TimedBeat) => (b.auto ? b.text.split(" · ")[0] : b.text);
// Safety rail (protocol 9): a beat from a safety-critical marker always says so.
const named = (b: TimedBeat) => short(b) + (b.unverified ? " · unverified" : "");
// Caption words above the track, without piling up: unverified notes always show their words, and
// any other caption closer than a seventh of the reel to one already shown keeps only its tick
// (and its title). Each is cut to that seventh's width (.st-tl-caps), the unverified mark never.
// Unverified notes that close together share one set of words and one mark, so neither name
// covers the other's mark.
const SPACING = 0.14;
export type CaptionWords = { id: string; t: number; text: string; unverified: boolean };
export function captionWords(beats: TimedBeat[], totalS: number): CaptionWords[] {
  const gap = totalS * SPACING;
  const caps = beats.filter((b) => b.kind === "caption").sort((a, b) => a.t - b.t);
  const marked: CaptionWords[] = [];
  for (const b of caps.filter((c) => c.unverified)) {
    const last = marked[marked.length - 1];
    if (last && b.t - last.t < gap) last.text += ` / ${short(b)}`;
    else marked.push({ id: b.id, t: b.t, text: short(b), unverified: true });
  }
  const kept = [...marked];
  for (const b of caps) {
    if (!b.unverified && kept.every((k) => Math.abs(k.t - b.t) >= gap)) kept.push({ id: b.id, t: b.t, text: short(b), unverified: false });
  }
  return kept.sort((a, b) => a.t - b.t);
}

// On a short lane (a phone, globals.css) words this close to an end are anchored on that end, not centred on
// their tick, so they and the unverified mark stay inside the bar.
const EDGE = 0.15;
export const captionSide = (t: number, totalS: number): "start" | "end" | undefined =>
  t < totalS * EDGE ? "start" : t > totalS * (1 - EDGE) ? "end" : undefined;

/** How far the last phase name may run past the lane's end (into the bar's own padding), in px. */
const PHASE_SLACK = 12;
/** Which phase names fit whole before the next phase starts, given their drawn widths and the lane's, in px. */
export function phaseFits(widths: number[], ts: number[], totalS: number, laneW: number): boolean[] {
  return ts.map((t, i) => {
    const room = ((i + 1 < ts.length ? ts[i + 1] : totalS) - t) / totalS * laneW + (i + 1 < ts.length ? 0 : PHASE_SLACK);
    return widths[i] <= room;
  });
}

export default function StudioTimeline({ info, playhead, disabled }: { info: ReelInfo; playhead: Playhead; disabled?: boolean }) {
  const playing = useStudio((s) => s.playing);
  const selected = useStudio((s) => s.selectedMarker);
  const { setPlaying, selectMarker } = useStudio.getState();
  const head = useRef<HTMLDivElement>(null), done = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLSpanElement>(null), lane = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const phaseBox = useRef<HTMLDivElement>(null);
  // Where a press began. A press on a tick stays a click unless it moves, and then it scrubs too.
  const press = useRef<{ x: number } | null>(null);
  const { totalS, beats, phases } = info;

  // Follow the playhead (aria-valuenow too: React renders it once as 0 and never rewrites it).
  // Also stop "playing" on the last frame: the reel parks there without calling onEnded when a
  // scrub lands exactly on the end, so the button must not stay on Pause.
  useEffect(() => {
    const show = (t: number) => {
      const pct = `${(clamp(t, 0, totalS) / totalS) * 100}%`;
      if (head.current) head.current.style.left = pct;
      if (done.current) done.current.style.width = pct;
      if (time.current) time.current.textContent = clock(t);
      lane.current?.setAttribute("aria-valuenow", String(Math.round(t)));
      lane.current?.setAttribute("aria-valuetext", `${clock(t)} of ${clock(totalS)}`);
      if (t >= totalS && useStudio.getState().playing) setPlaying(false);
    };
    show(playhead.now());
    return playhead.subscribe(show);
  }, [playhead, totalS, setPlaying]);

  // Each phase name is marked whether it fits whole before the next phase; on a phone's short lane the
  // ones that do not are hidden (globals.css), so no name is half covered. Again whenever the lane resizes.
  useEffect(() => {
    const box = phaseBox.current;
    if (!box) return;
    const mark = () => {
      const spans = Array.from(box.children) as HTMLElement[];
      const fits = phaseFits(spans.map((el) => el.offsetWidth), phases.map((p) => p.t), totalS, box.clientWidth);
      spans.forEach((el, i) => { el.dataset.fits = String(fits[i]); });
    };
    let live = true;
    mark();
    void document.fonts?.ready.then(() => { if (live) mark(); }); // measured in the fallback font, a name may be narrower than drawn
    const sized = new ResizeObserver(mark);
    sized.observe(box);
    return () => { live = false; sized.disconnect(); };
  }, [phases, totalS]);

  const seek = (t: number) => playhead.seek(clamp(t, 0, totalS));
  const scrubTo = (clientX: number) => {
    const r = lane.current?.getBoundingClientRect();
    if (r && r.width > 0) seek(((clientX - r.left) / r.width) * totalS);
  };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    press.current = { x: e.clientX };
    if ((e.target as Element).closest(".st-tick")) return; // a tick's own click decides, unless the press moves
    dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); scrubTo(e.clientX);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!press.current) return;
    if (e.buttons === 0) { release(); return; } // released outside the bar (a tick press is not captured): a hover must not scrub
    if (!dragging.current) {
      if (Math.abs(e.clientX - press.current.x) < 4) return;
      // Captured from here on, so the click lands on the track and not on the tick the press began on.
      dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId);
    }
    scrubTo(e.clientX);
  };
  const release = () => { dragging.current = false; press.current = null; };
  const keys = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const to = { ArrowLeft: playhead.now() - 1, ArrowRight: playhead.now() + 1, Home: 0, End: totalS }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    seek(to);
  };
  const toggle = () => {
    if (playing) { setPlaying(false); return; }
    if (playhead.now() >= totalS) playhead.seek(0); // play from the last frame starts over
    setPlaying(true);
    track("reel_play", { props: { surface: "studio" } });
  };
  const jump = (b: TimedBeat) => {
    seek(b.t + SEEK_INTO_S);
    if (b.markerIndex !== undefined) selectMarker(b.markerIndex);
  };
  const at = (t: number) => ({ left: `${(clamp(t, 0, totalS) / totalS) * 100}%` });
  const long = totalS > LONG_REEL_S;

  return (
    <footer className="st-timeline st-glass" aria-label="Reel timeline">
      <button type="button" className="st-tl-play" onClick={toggle} disabled={disabled}
        aria-label={playing ? "Pause the reel" : "Play the reel"} title={disabled ? "Choose the kind of day first" : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M8 5v14 M16 5v14" /> : <path d="M8 5l11 7-11 7z" />}</svg>
      </button>
      <div className="st-tl-time">
        <span ref={time}>0:00</span>
        <small className={long ? "is-long" : undefined} title={long ? "Longer than 90 seconds" : undefined}>{clock(totalS)}</small>
      </div>
      <div className="st-tl-lane">
        <div className="st-tl-caps" aria-hidden="true">
          {captionWords(beats, totalS).map((w) => (
            <span key={w.id} style={at(w.t)} className={w.unverified ? "is-unverified" : undefined} data-side={captionSide(w.t, totalS)}>
              <b>{w.text}</b>{w.unverified && <i>{"\u00a0·\u00a0unverified"}</i>}
            </span>
          ))}
        </div>
        {/* Pointer scrubbing is a mouse and touch shortcut; keyboard users have the slider's keys. */}
        <div className={"st-tl-track" + (disabled ? " is-disabled" : "")}
          onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
          <div className="st-tl-bar" ref={lane} role="slider" tabIndex={disabled ? -1 : 0} aria-label="Scrub the reel"
            aria-disabled={disabled || undefined} aria-valuemin={0} aria-valuemax={Math.round(totalS)} aria-valuenow={0} onKeyDown={keys}>
            <div className="st-tl-done" ref={done} />
          </div>
          <div className="st-tl-ticks">
            {beats.map((b) => (
              <button key={b.id} type="button" style={at(b.t)} title={named(b)} aria-label={`${named(b)}, ${clock(b.t)}`} disabled={disabled}
                className={`st-tick is-${b.kind}${b.unverified ? " is-unverified" : ""}${b.markerIndex !== undefined && b.markerIndex === selected ? " is-selected" : ""}`}
                onClick={() => jump(b)} />
            ))}
          </div>
          <div className="st-tl-head" ref={head} />
        </div>
        <div className="st-tl-phases" aria-hidden="true" ref={phaseBox}>
          {phases.map((p) => <span key={p.label} style={at(p.t)}>{p.label}</span>)}
        </div>
      </div>
    </footer>
  );
}
