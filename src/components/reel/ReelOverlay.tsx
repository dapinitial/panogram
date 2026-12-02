"use client";

// Everything drawn over the map: the title, the HUD, the caption, the photo card, the brand,
// the summit's confetti and the loading cover. React renders it once; each animation frame
// `paint(frame)` writes straight into the DOM through refs, so nothing re-renders per frame.
// A card with several photos shows dots in every mode; while paused (`steppable`: never in export,
// never while the embed plays) its arrows and a swipe step through it without moving the playhead.
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type SyntheticEvent } from "react";
import { createCarousel } from "@/lib/reel/carousel";
import { pointAt, type Track } from "@/lib/reel/track";
import type { ReelConfig, ReelFrame } from "@/lib/reel/types";
import ReelConfetti, { type ReelConfettiHandle } from "./ReelConfetti";

export type ReelOverlayHandle = { paint(frame: ReelFrame): void; ready(): Promise<void> };
type Units = NonNullable<ReelConfig["units"]>;

const FT = 3.28084, MI = 1609.344, PROF = 80;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
// Imperial leads unless the editor chose metric; "both" adds metres as a second line.
const ele = (m: number, u: Units) => (u === "metric" ? `${fmt(m)} M` : `${fmt(m * FT)} FT`);
const dist = (m: number, u: Units) => (u === "metric" ? `${(m / 1000).toFixed(1)} KM` : `${(m / MI).toFixed(1)} MI`);

export default function ReelOverlay(props: {
  ref: Ref<ReelOverlayHandle>; track: Track; title: string; region: string; kicker: string; units: Units;
  topWord: string; oneWay: boolean; logoUrl: string; covered: boolean; confetti: boolean; steppable: boolean;
}) {
  const { ref, track, units, steppable } = props;
  const hero = useRef<HTMLDivElement>(null), hud = useRef<HTMLDivElement>(null);
  const eleBig = useRef<HTMLDivElement>(null), eleNum = useRef<HTMLSpanElement>(null), eleM = useRef<HTMLSpanElement>(null);
  const gain = useRef<HTMLElement>(null), walk = useRef<HTMLElement>(null), slope = useRef<HTMLElement>(null), clock = useRef<HTMLSpanElement>(null);
  const done = useRef<SVGPathElement>(null), dot = useRef<SVGCircleElement>(null);
  const cap = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), cardImg = useRef<HTMLImageElement>(null), cardTxt = useRef<HTMLSpanElement>(null);
  const confetti = useRef<ReelConfettiHandle>(null);
  const dots = useRef<HTMLDivElement>(null), prev = useRef<HTMLButtonElement>(null), next = useRef<HTMLButtonElement>(null);
  const [carousel] = useState(createCarousel);
  const lastCard = useRef<ReelFrame["card"]>(null), steppableRef = useRef(steppable), swipeX = useRef<number | null>(null);

  // The card: its photo (the timeline's, or the one stepped to), dots, arrows and the safety mark.
  const paintCard = useCallback((c: ReelFrame["card"]) => {
    lastCard.current = c;
    const el = card.current;
    if (!el) return;
    const o = c?.opacity ?? 0;
    const pop = o < 1 ? 1 - (1 - o) ** 3 : 1; // quick settle, like a print dropped on a table
    const n = c?.photos.length ?? 0, index = c ? carousel.index(c) : 0;
    if (c) {
      const src = c.photos[index] ?? "";
      // A card with no photos is the Studio's placeholder.
      if (cardImg.current && cardImg.current.getAttribute("src") !== src) { if (src) cardImg.current.src = src; else cardImg.current.removeAttribute("src"); }
      if (cardImg.current) { cardImg.current.hidden = !src; cardImg.current.alt = n > 1 ? `Photo ${index + 1} of ${n}` : ""; }
      if (cardTxt.current) cardTxt.current.hidden = !!src;
      // Safety rail (protocol 9): a safety-critical marker's photos are dashed amber and marked unverified.
      el.classList.toggle("is-unverified", !!c.unverified);
      const d = dots.current;
      if (d) {
        const want = n > 1 ? n : 0;
        if (d.childElementCount !== want) d.replaceChildren(...Array.from({ length: want }, () => document.createElement("i")));
        Array.from(d.children).forEach((dot, k) => dot.classList.toggle("is-on", k === index));
      }
    }
    const arrows = steppableRef.current && n > 1 && o > 0;
    el.classList.toggle("is-steppable", arrows);
    if (prev.current) prev.current.hidden = !arrows;
    if (next.current) next.current.hidden = !arrows;
    el.style.opacity = String(o);
    // A card faded out still holds its last photo and mark: keep them from screen readers until it shows again.
    el.setAttribute("aria-hidden", String(o === 0));
    el.style.transform = `rotate(${lerp(-9, -3, pop)}deg) scale(${lerp(0.7, 1, pop)})`;
  }, [carousel]);

  // Pausing shows the arrows at once (a paused reel does not repaint); playing hands the card back to the timeline.
  useEffect(() => {
    steppableRef.current = steppable;
    if (!steppable) carousel.reset();
    paintCard(lastCard.current);
  }, [steppable, carousel, paintCard]);

  const step = (by: 1 | -1) => {
    const c = lastCard.current;
    if (!c || !steppableRef.current) return;
    carousel.step(c, by);
    paintCard(c);
  };
  // In the embed the whole frame is the play button (click, Enter, Space): a press meant for the card must not reach it.
  const keep = (e: SyntheticEvent) => e.stopPropagation();

  // The elevation profile for the HUD sparkline, in a 100 × 24 box.
  const prof = useMemo(() => Array.from({ length: PROF + 1 }, (_, i) => {
    const e = pointAt(track, (i / PROF) * track.totalM).eleM;
    return [(i / PROF) * 100, 22 - ((e - track.startEleM) / (track.topEleM - track.startEleM || 1)) * 20] as [number, number];
  }), [track]);
  const profD = prof.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");

  useImperativeHandle(ref, () => ({
    paint(f) {
      if (hero.current) hero.current.style.opacity = String(f.titleOpacity);
      if (hud.current) hud.current.style.opacity = String(f.hudOpacity);
      if (eleNum.current) eleNum.current.textContent = fmt(units === "metric" ? f.hud.eleM : f.hud.eleM * FT);
      if (eleM.current) eleM.current.textContent = `${fmt(f.hud.eleM)} M · `;
      // The summit moment: the elevation lands with one pulse.
      if (eleBig.current) eleBig.current.style.transform = f.summit ? `scale(${1 + 0.12 * Math.sin(Math.PI * f.summit.pulse)})` : "";
      if (gain.current) gain.current.textContent = `+${ele(f.hud.gainedM, units)}`;
      if (walk.current) walk.current.textContent = dist(f.hud.walkedM, units);
      if (slope.current) slope.current.textContent = `≈${Math.max(0, Math.round(f.hud.slopeDeg))}°`;
      if (clock.current) { clock.current.textContent = f.hud.clock ?? ""; clock.current.hidden = !f.hud.clock; }

      const x = clamp(f.progress) * PROF, i = Math.min(PROF - 1, Math.floor(x)), k = x - i;
      const dx = lerp(prof[i][0], prof[i + 1][0], k).toFixed(2), dy = lerp(prof[i][1], prof[i + 1][1], k).toFixed(2);
      done.current?.setAttribute("d", prof.slice(0, i + 1).map(([a, b], j) => `${j ? "L" : "M"}${a.toFixed(2)} ${b.toFixed(2)}`).join(" ") + ` L${dx} ${dy}`);
      dot.current?.setAttribute("cx", dx);
      dot.current?.setAttribute("cy", dy);

      if (cap.current) {
        const o = f.caption?.opacity ?? 0;
        if (f.caption) {
          // Safety rail (protocol 9): a note on a safety-critical marker is an observation, never authoritative.
          // The caption wraps inside the HUD; no-break spaces keep the mark one piece on whichever line it lands.
          cap.current.textContent = f.caption.unverified ? `${f.caption.text} · unverified` : f.caption.text;
          cap.current.classList.toggle("is-unverified", !!f.caption.unverified);
        }
        cap.current.style.opacity = String(o);
        cap.current.style.transform = `translateY(${(1 - o) * 1.2}cqw)`;
      }
      paintCard(f.card);
      confetti.current?.paint(f);
    },
    // Export waits on this so a card's first captured frame is never an empty print.
    // A broken URL rejects decode(); that must not hang the capture.
    async ready() {
      const img = cardImg.current;
      if (img && !img.hidden && img.getAttribute("src")) await img.decode().catch(() => {});
    },
  }), [units, prof, paintCard]);

  const climbM = track.topEleM - track.startEleM;
  // Two columns, each a 9:16 frame of the frame's height (the whole frame at 9:16): the story on the
  // left, the photo and the logo on the right. Each is its own size container, so cqw means the column.
  return (
    <>
      <div className="reel-col reel-col--left">
        <div className="reel-hero" ref={hero}>
          {props.kicker && <div className="reel-kicker">{props.kicker}</div>}
          <h1>{props.title}</h1>
          <dl>
            <div><dt>{props.topWord}</dt><dd>{ele(track.topEleM, units)}</dd></div>
            <div><dt>Climb</dt><dd>+{ele(climbM, units)}</dd></div>
            <div><dt>Distance</dt><dd>{dist(track.totalM, units)}{props.oneWay && <> <small>one way</small></>}</dd></div>
          </dl>
        </div>

        <div className="reel-hud" ref={hud} style={{ opacity: 0 }}>
          <div className="reel-kicker">{props.region} <span className="reel-clock" ref={clock} hidden /></div>
          <div className="reel-ele" ref={eleBig}><span ref={eleNum}>0</span><small>{units === "metric" ? "M" : "FT"}</small></div>
          <div className="reel-sub">
            {units === "both" && <span ref={eleM} />}Gained <b ref={gain} /> · Walked <b ref={walk} />
          </div>
          <div className="reel-row">
            <svg className="reel-profile" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
              <path d={profD} className="reel-profile-base" />
              <path d="M0 22" className="reel-profile-done" ref={done} />
              <circle r="1.1" className="reel-profile-dot" ref={dot} />
            </svg>
            <div className="reel-slope"><span>Slope</span><b ref={slope}>≈0°</b></div>
          </div>
          <div className="reel-cap" ref={cap} style={{ opacity: 0 }} />
        </div>
      </div>

      <div className="reel-col reel-col--right">
        <div className="reel-card" ref={card} style={{ opacity: 0 }}
          onPointerDown={(e) => {
            if (!steppableRef.current || (e.target as Element).closest("button")) return;
            swipeX.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); // the swipe may end off the card
          }}
          onPointerUp={(e) => { const x = swipeX.current; swipeX.current = null; if (x !== null && Math.abs(e.clientX - x) > 24) step(e.clientX < x ? 1 : -1); }}
          onPointerCancel={() => { swipeX.current = null; }}
          onClick={(e) => { if (steppableRef.current) e.stopPropagation(); }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- marker photos are arbitrary storage URLs, painted per frame */}
          <img ref={cardImg} alt="" hidden draggable={false} />
          <span ref={cardTxt}>Your photo here</span>
          <b className="reel-card-mark">unverified</b>
          <div className="reel-dots" ref={dots} aria-hidden="true" />
          <button type="button" className="reel-card-step is-prev" ref={prev} hidden aria-label="Previous photo" onKeyDown={keep} onClick={(e) => { keep(e); step(-1); }}>‹</button>
          <button type="button" className="reel-card-step is-next" ref={next} hidden aria-label="Next photo" onKeyDown={keep} onClick={(e) => { keep(e); step(1); }}>›</button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- the deployment's own logo, any URL */}
        {props.logoUrl && <img className="reel-brand" src={props.logoUrl} alt="" />}
      </div>

      {props.confetti && <div className="reel-col reel-col--mid"><ReelConfetti ref={confetti} /></div>}

      <div className={"reel-cover" + (props.covered ? "" : " is-off")} aria-hidden={!props.covered}>
        <span>Lifting the mountain</span>
        <i><span /></i>
      </div>
    </>
  );
}
