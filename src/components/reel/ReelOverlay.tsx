"use client";

// Everything drawn over the map: the title, the HUD, the caption, the photo card, the brand,
// the summit's confetti and the loading cover. React renders it once; each animation frame
// `paint(frame)` writes straight into the DOM through refs, so nothing re-renders per frame.
// The photo card (its steps, its link, the Studio's empty card as a button) is ReelCard.
import { useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { brandLogo } from "@/lib/brand";
import type { PhotoLinks } from "@/lib/reel/photo-links";
import BrandLogo from "../BrandLogo";
import { pointAt, type Track } from "@/lib/reel/track";
import type { ReelConfig, ReelFrame } from "@/lib/reel/types";
import ReelCard, { type ReelCardHandle } from "./ReelCard";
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
  topWord: string; oneWay: boolean; logoUrl: string; logoMotionUrl: string; covered: boolean; confetti: boolean; steppable: boolean;
  links?: PhotoLinks; onAddPhoto?: () => void; onLinkOpen: () => void;
}) {
  const { ref, track, units } = props;
  const hero = useRef<HTMLDivElement>(null), hud = useRef<HTMLDivElement>(null);
  const eleBig = useRef<HTMLDivElement>(null), eleNum = useRef<HTMLSpanElement>(null), eleM = useRef<HTMLSpanElement>(null);
  const gain = useRef<HTMLElement>(null), walk = useRef<HTMLElement>(null), slope = useRef<HTMLElement>(null), clock = useRef<HTMLSpanElement>(null);
  const done = useRef<SVGPathElement>(null), dot = useRef<SVGCircleElement>(null);
  const cap = useRef<HTMLDivElement>(null), card = useRef<ReelCardHandle>(null);
  const confetti = useRef<ReelConfettiHandle>(null);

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
      card.current?.paint(f.card);
      confetti.current?.paint(f);
    },
    // Export waits on this so a card's first captured frame is never an empty print.
    ready: async () => { await card.current?.ready(); },
  }), [units, prof]);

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
        <ReelCard ref={card} steppable={props.steppable} links={props.links} onAdd={props.onAddPhoto} onLinkOpen={props.onLinkOpen} />
        {props.logoUrl && <BrandLogo className="reel-brand" {...brandLogo({ logoUrl: props.logoUrl, logoMotionUrl: props.logoMotionUrl }, false)} alt="" />}
      </div>

      {props.confetti && <div className="reel-col reel-col--mid"><ReelConfetti ref={confetti} /></div>}

      <div className={"reel-cover" + (props.covered ? "" : " is-off")} aria-hidden={!props.covered}>
        <span>Lifting the mountain</span>
        <i><span /></i>
      </div>
    </>
  );
}
