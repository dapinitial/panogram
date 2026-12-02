// Label pins on the terrain: one per label, milestone and landmark beat, plus the named peaks
// on the horizon from /api/peaks. Their fades come from the frame; this file only places them.
import mapboxgl from "mapbox-gl";
import { distanceM } from "@/lib/geo";
import type { Beat } from "@/lib/reel/beats";
import type { TrackPoint } from "@/lib/reel/track";
import type { ReelFrame } from "@/lib/reel/types";

const PIN_KINDS = new Set<Beat["kind"]>(["label", "milestone", "landmark"]);
const KIND_CLASS: Partial<Record<Beat["kind"], string>> = { label: "reel-pin--label", milestone: "reel-pin--mile", landmark: "reel-pin--far" };

/** Mapbox owns a marker element's own opacity (it fades markers behind terrain), so ours goes on an inner element. */
function pin(map: mapboxgl.Map, text: string, cls: string, lng: number, lat: number) {
  const el = document.createElement("div"), inner = document.createElement("div");
  inner.className = "reel-pin " + cls;
  inner.append(document.createElement("i"), Object.assign(document.createElement("span"), { textContent: text }));
  inner.style.opacity = "0";
  el.append(inner);
  const marker = new mapboxgl.Marker({ element: el, anchor: "left", offset: [-4, 0] }).setLngLat([lng, lat]).addTo(map);
  return { marker, inner };
}

export type ReelPins = { paint(frame: ReelFrame): void; remove(): void };

/** Pins for the timeline's beats. Rebuilt (remove, then create) whenever the beats change. */
export function createBeatPins(map: mapboxgl.Map, beats: Beat[]): ReelPins {
  const pins = new Map<string, ReturnType<typeof pin>>();
  for (const b of beats) {
    if (!PIN_KINDS.has(b.kind) || b.lat === undefined || b.lng === undefined) continue;
    // Safety rail (protocol 9): never authoritative, always marked unverified.
    const text = b.unverified ? `${b.text} · unverified` : b.text;
    pins.set(b.id, pin(map, text, (KIND_CLASS[b.kind] ?? "") + (b.unverified ? " is-unverified" : ""), b.lng, b.lat));
  }
  let shown = new Set<string>();
  return {
    paint(frame) {
      const next = new Set<string>();
      for (const l of frame.labels) {
        const p = pins.get(l.beatId);
        if (!p) continue;
        p.inner.style.opacity = String(l.opacity);
        next.add(l.beatId);
      }
      for (const id of shown) if (!next.has(id)) { const p = pins.get(id); if (p) p.inner.style.opacity = "0"; }
      shown = next;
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
  let pins: ReturnType<typeof pin>[] = [];
  let dead = false, lastOpacity = "";
  fetch(`/api/peaks?lat=${top.lat.toFixed(4)}&lng=${top.lng.toFixed(4)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { peaks?: Peak[] } | null) => {
      if (dead || !j?.peaks) return;
      pins = j.peaks
        .filter((k) => distanceM(k.lat, k.lng, top.lat, top.lng) > 2500 && (k.ele ?? 0) > 3000)
        .slice(0, 4)
        .map((k) => pin(map, k.name, "reel-pin--peak", k.lng, k.lat));
      for (const p of pins) p.inner.style.opacity = lastOpacity || "0";
    })
    .catch(() => {});
  return {
    paint(frame) {
      lastOpacity = String(frame.hudOpacity * Math.min(1, Math.max(0, (frame.progress - 0.86) / 0.06)));
      for (const p of pins) p.inner.style.opacity = lastOpacity;
    },
    remove() { dead = true; for (const p of pins) p.marker.remove(); pins = []; },
  };
}
