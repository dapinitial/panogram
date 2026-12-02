// Label pins on the terrain: one per label, milestone and landmark beat, plus the named peaks
// on the horizon from /api/peaks. Their fades come from the frame; this file places them and,
// every paint, keeps each label inside the frame (lib/reel/pin-place.ts decides the side).
import mapboxgl from "mapbox-gl";
import { distanceM } from "@/lib/geo";
import type { Beat } from "@/lib/reel/beats";
import { placePin, type PinSide } from "@/lib/reel/pin-place";
import type { TrackPoint } from "@/lib/reel/track";
import type { ReelFrame } from "@/lib/reel/types";

const PIN_KINDS = new Set<Beat["kind"]>(["label", "milestone", "landmark"]);
const KIND_CLASS: Partial<Record<Beat["kind"], string>> = { label: "reel-pin--label", milestone: "reel-pin--mile", landmark: "reel-pin--far" };
// Safety rail (protocol 9): its own element, so a long name is shortened and the mark never is.
const MARK = "\u00a0·\u00a0unverified";

type Pin = {
  marker: mapboxgl.Marker; inner: HTMLDivElement; text: HTMLSpanElement; name: HTMLSpanElement; mark: HTMLSpanElement | null;
  lngLat: [number, number]; prefer: PinSide; dotW: number; natural: number; side: PinSide; maxW: number;
};

/** Mapbox owns a marker element's own opacity (it fades markers behind terrain), so ours goes on an inner element. */
function pin(map: mapboxgl.Map, label: string, cls: string, lng: number, lat: number, o: { unverified?: boolean; prefer: PinSide }): Pin {
  const el = document.createElement("div"), inner = document.createElement("div");
  inner.className = "reel-pin " + cls + (o.unverified ? " is-unverified" : "");
  const text = Object.assign(document.createElement("span"), { className: "reel-pin-text" });
  const name = Object.assign(document.createElement("span"), { className: "reel-pin-name", textContent: label });
  const mark = o.unverified ? Object.assign(document.createElement("span"), { className: "reel-pin-mark", textContent: MARK }) : null;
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
  return { marker, inner, text, name, mark, lngLat: [lng, lat], prefer: o.prefer, dotW, natural: 0, side: o.prefer, maxW: Infinity };
}

/**
 * Keep shown labels inside the frame: reads first (positions, widths), then writes, so one
 * paint forces at most one layout. Runs every paint, so it holds while the camera moves.
 */
function fit(map: mapboxgl.Map, pins: Pin[]) {
  if (!pins.length) return;
  const frameW = map.getContainer().clientWidth;
  // The name is overflow-hidden, so its scrollWidth is its full width even while shortened.
  // Measured once, the first paint the pin shows (until then it may not be laid out).
  for (const p of pins) if (!p.natural) p.natural = p.name.scrollWidth + (p.mark?.offsetWidth ?? 0);
  const placed = pins.map((p) => placePin({ x: map.project(p.lngLat).x, frameW, textW: p.natural, dotW: p.dotW, prefer: p.prefer }));
  pins.forEach((p, k) => {
    const { side, maxW } = placed[k];
    if (side !== p.side) { p.side = side; p.inner.dataset.side = side; }
    // A place behind the globe projects far off; no label is ever wider than the frame.
    const w = Math.floor(Math.min(maxW, frameW));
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
  let shown = new Set<string>();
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
      shown = next;
      fit(map, visible);
    },
    remove() { for (const p of pins.values()) p.marker.remove(); pins.clear(); },
  };
}

type Peak = { name: string; ele: number | null; lat: number; lng: number };

/**
 * Named peaks round the top, from the app's own OpenStreetMap peaks route, shown once the
 * horizon opens near the top. If that lookup is down there are simply no horizon labels.
 */
export function createPeakPins(map: mapboxgl.Map, top: TrackPoint): ReelPins {
  let pins: Pin[] = [];
  let dead = false, lastOpacity = "";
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
      if (lastOpacity !== "0") fit(map, pins);
    },
    remove() { dead = true; for (const p of pins) p.marker.remove(); pins = []; },
  };
}
