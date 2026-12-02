// Label pins on the terrain: one per label, milestone and landmark beat, plus the named peaks
// on the horizon from /api/peaks. Their fades come from the frame; this file places them and,
// every paint, keeps each label inside the frame (lib/reel/pin-place.ts decides the side).
import mapboxgl from "mapbox-gl";
import { distanceM } from "@/lib/geo";
import type { Beat } from "@/lib/reel/beats";
import { placePin, type PinSide, type Rect } from "@/lib/reel/pin-place";
import type { TrackPoint } from "@/lib/reel/track";
import type { ReelFrame } from "@/lib/reel/types";

const PIN_KINDS = new Set<Beat["kind"]>(["label", "milestone", "landmark"]);
const KIND_CLASS: Partial<Record<Beat["kind"], string>> = { label: "reel-pin--label", milestone: "reel-pin--mile", landmark: "reel-pin--far" };
// Safety rail (protocol 9): its own element, so a long name is shortened and the mark never is.
// Right of the dot it trails the name; left of it, it leads (mark, name, dot), so a cut takes the name.
const MARK_AFTER = "\u00a0·\u00a0unverified", MARK_BEFORE = "unverified\u00a0·\u00a0";

type Pin = {
  marker: mapboxgl.Marker; inner: HTMLDivElement; text: HTMLSpanElement; name: HTMLSpanElement; mark: HTMLSpanElement | null;
  lngLat: [number, number]; prefer: PinSide; dotW: number; natural: number; markW: number; lineH: number;
  side: PinSide; maxW: number; hidden: boolean; wordless: boolean;
};

/** Mapbox owns a marker element's own opacity (it fades markers behind terrain), so ours goes on an inner element. */
function pin(map: mapboxgl.Map, label: string, cls: string, lng: number, lat: number, o: { unverified?: boolean; prefer: PinSide }): Pin {
  const el = document.createElement("div"), inner = document.createElement("div");
  inner.className = "reel-pin " + cls + (o.unverified ? " is-unverified" : "");
  const text = Object.assign(document.createElement("span"), { className: "reel-pin-text" });
  const name = Object.assign(document.createElement("span"), { className: "reel-pin-name", textContent: label });
  const mark = o.unverified ? Object.assign(document.createElement("span"), { className: "reel-pin-mark", textContent: o.prefer === "left" ? MARK_BEFORE : MARK_AFTER }) : null;
  text.append(name, ...(mark ? [mark] : []));
  inner.append(document.createElement("i"), text);
  inner.style.opacity = "0";
  inner.dataset.side = o.prefer;
  // Safety rail: an unverified label rides above the photo card, so the card never hides the mark.
  if (o.unverified) el.className = "reel-pin-host--unverified";
  el.append(inner);
  const dotW = o.unverified ? 10 : 8; // as in .reel-pin i
  // Anchored at the element's left edge, pulled back half a dot so the dot's centre is the place.
  const marker = new mapboxgl.Marker({ element: el, anchor: "left", offset: [-dotW / 2, 0] }).setLngLat([lng, lat]).addTo(map);
  return { marker, inner, text, name, mark, lngLat: [lng, lat], prefer: o.prefer, dotW, natural: 0, markW: 0, lineH: 0, side: o.prefer, maxW: Infinity, hidden: false, wordless: false };
}

// The frame's size and what an unverified mark must stay clear of (the logo, the HUD, ...), read once
// per painted frame and shared by the beat pins and the peak pins (both get the same frame object).
// `clear` is the caption's text while it shows, and the HUD's text while it shows: no label's words may cover
// them (so a caption's "unverified" mark is never under them, and the HUD's figures stay readable), and a dot on
// them hides. The HUD's text, not its whole box: the box is most of the upper frame, and pins belong there.
type Geometry = { w: number; h: number; avoid: Rect[]; clear: Rect[] };
const AVOID = [".reel-brand", ".reel-hud", ".mapboxgl-ctrl-bottom-left", ".mapboxgl-ctrl-bottom-right"];
// The place and clock line, the big elevation, the gained and walked line, the slope read-out, and the
// profile's line (a label across it reads as struck through).
const HUD_TEXT = ".reel-hud > .reel-kicker, .reel-ele, .reel-sub, .reel-profile, .reel-slope";
const geometry = new WeakMap<mapboxgl.Map, { frame: ReelFrame; geo: Geometry }>();
function geometryOf(map: mapboxgl.Map, frame: ReelFrame): Geometry {
  const hit = geometry.get(map);
  if (hit?.frame === frame) return hit.geo;
  const box = map.getContainer(), reel = box.parentElement;
  const origin = box.getBoundingClientRect();
  const avoid: Rect[] = [], clear: Rect[] = [];
  const local = (r: DOMRect): Rect => ({ left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top });
  // The HUD and logo are in the overlay's columns; Mapbox's logo and attribution sit in the bottom
  // corners; on the embed page the "Panogram" wordmark is the reel's sibling, drawn over it.
  const els = [...AVOID.map((sel) => reel?.querySelector(sel)), reel?.parentElement?.querySelector(":scope > .embed-brand")];
  for (const el of els) if (el) avoid.push(local(el.getBoundingClientRect()));
  // Text no label's words may cover, by its own tight boxes (not the blocks' widths): the showing caption,
  // and the HUD's own lines while it shows. One Range read per element, in this same batch of reads.
  const text = document.createRange();
  const cap = (frame.caption?.opacity ?? 0) > 0 ? reel?.querySelector(".reel-cap") : null;
  const hud = frame.hudOpacity > 0 ? [...(reel?.querySelectorAll(HUD_TEXT) ?? [])] : [];
  for (const el of cap ? [cap, ...hud] : hud) {
    text.selectNodeContents(el);
    for (const r of text.getClientRects()) if (r.width > 0 && r.height > 0) clear.push(local(r));
  }
  const geo = { w: box.clientWidth, h: box.clientHeight, avoid, clear };
  geometry.set(map, { frame, geo });
  return geo;
}

/**
 * Measure again once web fonts arrive (fonts.ready, and each later `loadingdone`): a label measured
 * in the fallback font can be narrower than it is drawn, and the unverified mark must fit whole.
 * Returns the unsubscribe.
 */
function onFonts(fn: () => void): () => void {
  const fonts = typeof document === "undefined" ? undefined : document.fonts;
  if (!fonts) return () => {};
  let live = true;
  const run = () => { if (live) fn(); };
  void fonts.ready.then(run);
  fonts.addEventListener("loadingdone", run);
  return () => { live = false; fonts.removeEventListener("loadingdone", run); };
}

/** Forget the measurements so the next fit takes them again, and fit the last frame now (a paused reel paints no more). */
function remeasure(map: mapboxgl.Map, pins: Iterable<Pin>, last: { frame: ReelFrame; pins: Pin[] } | null) {
  for (const p of pins) p.natural = 0;
  geometry.delete(map); // the HUD and the logo may have changed size too
  if (last) fit(map, last.frame, last.pins);
}

/**
 * Keep shown labels honest and inside the frame (lib/reel/pin-place.ts): reads first, then
 * writes. Runs every paint, so it holds while the camera moves.
 */
function fit(map: mapboxgl.Map, frame: ReelFrame, pins: Pin[]) {
  if (!pins.length) return;
  const geo = geometryOf(map, frame);
  // The name is overflow-hidden, so its scrollWidth is its full width even while shortened.
  // Measured the first paint the pin shows (until then it may not be laid out), and again when fonts arrive.
  for (const p of pins) if (!p.natural) {
    p.markW = p.mark?.offsetWidth ?? 0;
    p.natural = p.name.scrollWidth + p.markW;
    p.lineH = p.inner.offsetHeight;
  }
  const placed = pins.map((p) => {
    const { x, y } = map.project(p.lngLat);
    return placePin({ x, y, frameW: geo.w, frameH: geo.h, textW: p.natural, markW: p.markW, lineH: p.lineH, dotW: p.dotW,
      prefer: p.prefer, current: p.hidden || p.wordless ? undefined : p.side, avoid: p.mark ? geo.avoid : undefined, clear: geo.clear });
  });
  pins.forEach((p, k) => {
    const r = placed[k];
    // Out of the shot, or its dot on a showing caption's text: nothing is drawn. Words with no whole,
    // uncovered place (a mark with nowhere whole to go, a line on a showing caption) hide; the dot stays,
    // so a critical pin keeps its dashed ring on the terrain (protocol 9).
    const all = !r.visible && !r.dot, words = !r.visible && r.dot;
    if (all !== p.hidden) { p.hidden = all; p.inner.style.visibility = all ? "hidden" : ""; }
    if (words !== p.wordless) { p.wordless = words; p.text.style.visibility = words ? "hidden" : ""; }
    if (!r.visible) return;
    if (r.side !== p.side) {
      p.side = r.side; p.inner.dataset.side = r.side;
      if (p.mark) p.mark.textContent = r.side === "left" ? MARK_BEFORE : MARK_AFTER;
    }
    const w = Math.floor(r.maxW);
    if (w !== p.maxW) { p.maxW = w; p.text.style.maxWidth = `${w}px`; }
  });
}

export type ReelPins = { paint(frame: ReelFrame): void; remove(): void };

/** Pins for the timeline's beats. Rebuilt (remove, then create) whenever the beats change. */
export function createBeatPins(map: mapboxgl.Map, beats: Beat[]): ReelPins {
  const pins = new Map<string, Pin>();
  for (const b of beats) {
    if (!PIN_KINDS.has(b.kind) || b.lat === undefined || b.lng === undefined) continue;
    // Safety rail (protocol 9): never authoritative, always marked unverified.
    // A landmark's text sits left of its dot, the others' right, until an edge says otherwise.
    pins.set(b.id, pin(map, b.text, KIND_CLASS[b.kind] ?? "", b.lng, b.lat, { unverified: b.unverified, prefer: b.kind === "landmark" ? "left" : "right" }));
  }
  let shown = new Set<string>(), last: { frame: ReelFrame; pins: Pin[] } | null = null;
  const offFonts = onFonts(() => remeasure(map, pins.values(), last));
  return {
    paint(frame) {
      const next = new Set<string>(), visible: Pin[] = [];
      for (const l of frame.labels) {
        const p = pins.get(l.beatId);
        if (!p) continue;
        p.inner.style.opacity = String(l.opacity);
        next.add(l.beatId); visible.push(p);
      }
      for (const id of shown) if (!next.has(id)) { const p = pins.get(id); if (p) p.inner.style.opacity = "0"; }
      shown = next; last = { frame, pins: visible };
      fit(map, frame, visible);
    },
    remove() { offFonts(); for (const p of pins.values()) p.marker.remove(); pins.clear(); },
  };
}

type Peak = { name: string; ele: number | null; lat: number; lng: number };

/**
 * Named peaks round the top, from the app's own OpenStreetMap peaks route, shown once the
 * horizon opens near the top. If that lookup is down there are simply no horizon labels.
 */
export function createPeakPins(map: mapboxgl.Map, top: TrackPoint): ReelPins {
  let pins: Pin[] = [];
  let dead = false, lastOpacity = "", last: { frame: ReelFrame; pins: Pin[] } | null = null;
  const offFonts = onFonts(() => remeasure(map, pins, last));
  fetch(`/api/peaks?lat=${top.lat.toFixed(4)}&lng=${top.lng.toFixed(4)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { peaks?: Peak[] } | null) => {
      if (dead || !j?.peaks) return;
      pins = j.peaks
        .filter((k) => distanceM(k.lat, k.lng, top.lat, top.lng) > 2500 && (k.ele ?? 0) > 3000)
        .slice(0, 4)
        .map((k) => pin(map, k.name, "reel-pin--peak", k.lng, k.lat, { prefer: "left" }));
      for (const p of pins) p.inner.style.opacity = lastOpacity || "0";
    })
    .catch(() => {});
  return {
    paint(frame) {
      lastOpacity = String(frame.hudOpacity * Math.min(1, Math.max(0, (frame.progress - 0.86) / 0.06)));
      for (const p of pins) p.inner.style.opacity = lastOpacity;
      last = lastOpacity !== "0" ? { frame, pins } : null;
      if (last) fit(map, frame, pins);
    },
    remove() { dead = true; offFonts(); for (const p of pins) p.marker.remove(); pins = []; },
  };
}
