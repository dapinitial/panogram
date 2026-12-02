"use client";

// The reel's photo card, painted per frame through refs like the rest of the overlay (ReelOverlay).
// A card with several photos shows dots in every mode; while paused (`steppable`: never in export,
// never while the embed plays) its arrows and a swipe step through it without moving the playhead.
// Two things only some players pass, so a player without them draws exactly the card it always did:
// - `links` (never in export): the photo on the card that has a valid link shows "See more ↗",
//   which opens it in a new tab and pauses the film (`onLinkOpen`), never toggling play or stepping.
// - `onAdd` (the Studio only): the empty "Your photo here" card is a button, "Add a photo here".
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref, type SyntheticEvent } from "react";
import { createCarousel } from "@/lib/reel/carousel";
import { linkFor, type PhotoLinks } from "@/lib/reel/photo-links";
import type { ReelFrame } from "@/lib/reel/types";

export type ReelCardHandle = { paint(card: ReelFrame["card"]): void; ready(): Promise<void> };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type Props = { ref: Ref<ReelCardHandle>; steppable: boolean; links?: PhotoLinks; onAdd?: () => void; onLinkOpen: () => void };

export default function ReelCard({ ref, steppable, links, onAdd, onLinkOpen }: Props) {
  const card = useRef<HTMLDivElement>(null), cardImg = useRef<HTMLImageElement>(null), cardTxt = useRef<HTMLSpanElement>(null);
  const dots = useRef<HTMLDivElement>(null), prev = useRef<HTMLButtonElement>(null), next = useRef<HTMLButtonElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const [carousel] = useState(createCarousel);
  const lastCard = useRef<ReelFrame["card"]>(null), steppableRef = useRef(steppable), swipeX = useRef<number | null>(null);
  const linksRef = useRef(links), addRef = useRef(onAdd);

  // The card: its photo (the timeline's, or the one stepped to), dots, arrows, its link and the safety mark.
  const paintCard = useCallback((c: ReelFrame["card"]) => {
    lastCard.current = c;
    const el = card.current;
    if (!el) return;
    const o = c?.opacity ?? 0;
    const pop = o < 1 ? 1 - (1 - o) ** 3 : 1; // quick settle, like a print dropped on a table
    const n = c?.photos.length ?? 0, index = c ? carousel.index(c) : 0;
    const src = c ? c.photos[index] ?? "" : "";
    if (c) {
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
    // The link follows the photo shown; a card faded out has none to reach by Tab.
    const a = link.current, href = a && src && o > 0 ? linkFor(linksRef.current, src) : null;
    if (a) { a.hidden = !href; if (href && a.getAttribute("href") !== href) a.href = href; }
    // The Studio's empty card, while it shows, is the button that adds a photo at its moment.
    const adds = !!addRef.current && !!c && n === 0 && o > 0;
    if (adds !== el.classList.contains("is-add")) {
      el.classList.toggle("is-add", adds);
      if (adds) { el.setAttribute("role", "button"); el.tabIndex = 0; el.setAttribute("aria-label", "Add a photo here"); }
      else { el.removeAttribute("role"); el.removeAttribute("tabindex"); el.removeAttribute("aria-label"); }
    }
    el.style.opacity = String(o);
    // A card faded out still holds its last photo and mark: keep them from screen readers until it shows again.
    el.setAttribute("aria-hidden", String(o === 0));
    el.style.transform = `rotate(${lerp(-9, -3, pop)}deg) scale(${lerp(0.7, 1, pop)})`;
  }, [carousel]);

  // New links or a new add handler show at once too: a paused film does not repaint by itself.
  useEffect(() => { linksRef.current = links; addRef.current = onAdd; paintCard(lastCard.current); }, [links, onAdd, paintCard]);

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
  const adding = () => !!card.current?.classList.contains("is-add");

  useImperativeHandle(ref, () => ({
    paint: paintCard,
    // Export waits on this so a card's first captured frame is never an empty print.
    // A broken URL rejects decode(); that must not hang the capture.
    async ready() {
      const img = cardImg.current;
      if (img && !img.hidden && img.getAttribute("src")) await img.decode().catch(() => {});
    },
  }), [paintCard]);

  return (
    <div className="reel-card" ref={card} style={{ opacity: 0 }}
      onPointerDown={(e) => {
        if (!steppableRef.current || (e.target as Element).closest("button, a")) return;
        swipeX.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); // the swipe may end off the card
      }}
      onPointerUp={(e) => { const x = swipeX.current; swipeX.current = null; if (x !== null && Math.abs(e.clientX - x) > 24) step(e.clientX < x ? 1 : -1); }}
      onPointerCancel={() => { swipeX.current = null; }}
      onClick={(e) => {
        if (adding()) { e.stopPropagation(); addRef.current?.(); return; }
        if (steppableRef.current) e.stopPropagation();
      }}
      onKeyDown={(e) => {
        if (!adding() || e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault(); e.stopPropagation(); addRef.current?.();
      }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- marker photos are arbitrary storage URLs, painted per frame */}
      <img ref={cardImg} alt="" hidden draggable={false} />
      <span ref={cardTxt}>Your photo here</span>
      <b className="reel-card-mark">unverified</b>
      <div className="reel-dots" ref={dots} aria-hidden="true" />
      <button type="button" className="reel-card-step is-prev" ref={prev} hidden aria-label="Previous photo" onKeyDown={keep} onClick={(e) => { keep(e); step(-1); }}>‹</button>
      <button type="button" className="reel-card-step is-next" ref={next} hidden aria-label="Next photo" onKeyDown={keep} onClick={(e) => { keep(e); step(1); }}>›</button>
      {links && (
        <a className="reel-card-link" ref={link} hidden target="_blank" rel="noopener noreferrer" draggable={false}
          onKeyDown={keep} onClick={(e) => { keep(e); onLinkOpen(); }}>See more ↗</a>
      )}
    </div>
  );
}
