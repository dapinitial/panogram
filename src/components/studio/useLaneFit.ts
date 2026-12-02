"use client";

import { useEffect, type RefObject } from "react";
import { capsHidden, nameShows, phaseFits } from "./lane-fit";

// Marks what fits on the Reel timeline's lane (lane-fit.ts decides; globals.css hides, on a phone only):
// - each phase name, data-fits: whole before the next phase starts, or not shown;
// - each unverified caption, data-name: its name cut to at least four characters, or the mark alone;
// - each ordinary caption, data-hidden: hidden where an unverified one would overprint it.
// Measured again when the lane resizes and when the web fonts arrive (a fallback font is narrower).
export function useLaneFit(phaseBox: RefObject<HTMLDivElement | null>, capBox: RefObject<HTMLDivElement | null>, phaseList: { t: number }[], totalS: number, beats: unknown) {
  useEffect(() => {
    const phases = phaseBox.current, caps = capBox.current;
    if (!phases || !caps) return;
    const mark = () => {
      const ps = Array.from(phases.children) as HTMLElement[];
      const fits = phaseFits(ps.map((el) => el.offsetWidth), phaseList.map((p) => p.t), totalS, phases.clientWidth);
      ps.forEach((el, i) => { el.dataset.fits = String(fits[i]); });

      const cs = Array.from(caps.children) as HTMLElement[];
      for (const el of cs) { delete el.dataset.name; delete el.dataset.hidden; } // measure as drawn whole first
      for (const el of cs) {
        const name = el.querySelector("b");
        if (el.classList.contains("is-unverified") && name) el.dataset.name = String(nameShows(name.clientWidth, name.scrollWidth, name.textContent?.length ?? 0));
      }
      const hidden = capsHidden(cs.map((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, unverified: el.classList.contains("is-unverified") };
      }));
      cs.forEach((el, i) => { if (hidden[i]) el.dataset.hidden = "true"; });
    };
    let live = true;
    mark();
    void document.fonts?.ready.then(() => { if (live) mark(); });
    const sized = new ResizeObserver(mark);
    sized.observe(phases);
    return () => { live = false; sized.disconnect(); };
  }, [phaseBox, capBox, phaseList, totalS, beats]); // beats: the captions change with them
}
