"use client";

// ─────────────────────────────────────────────────────────────────────────────
// SPIKE — THROWAWAY. A "night climb" reel on the Pico de Orizaba demo route:
// headlamps ahead of the route head, a route that draws as it goes, live
// elevation / gained / walked counters, an elevation profile, a clock, and a
// continuous night → blue hour → alpenglow → day atmosphere, plus Mapbox's
// snow and rain. Dev-only (/lab/climb). Not wired to trips, the CMS or the embed.
//
// The one idea worth keeping: EVERYTHING is a pure function of one time value
// (`apply(t)`), so the scrubber, playback and a future frame-by-frame video
// export all drive the same code.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { FEATURED } from "@/lib/featured";
import { bearingBetween, distanceM } from "@/lib/geo";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
const ACCENT = "#c8ff5c";      // our route colour (brand accent-bright)
const LAMP = "#fff1c2";        // warm headlamp white

// Timeline, seconds.
const HERO = 3, FALL = 3, CLIMB = 40, OUT = 6;
const TOTAL = HERO + FALL + CLIMB + OUT;
/** Route progress (0..1) during the climb, as a function of how far through the climb we are (0..1). */
const progressAt = (u: number) => u * 0.7 + ((1 - Math.cos(Math.PI * u)) / 2) * 0.3;
/** The second on the timeline at which the route head reaches progress `p`. */
function timeOfProgress(p: number): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (progressAt(mid) < p) lo = mid; else hi = mid; }
  return HERO + FALL + lo * CLIMB;
}

const FT = 3.28084, MI = 1609.344;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const angDelta = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const css = (c: RGB) => `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`;
/** Interpolate a value across keyframes [[at, value], …] (numbers or colours). */
function kf<T extends number | RGB>(stops: [number, T][], t: number): T {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, a] = stops[i - 1], [t1, b] = stops[i];
      const f = (t - t0) / (t1 - t0 || 1);
      if (typeof a === "number") return lerp(a, b as number, f) as T;
      const A = a as RGB, B = b as RGB;
      return [lerp(A[0], B[0], f), lerp(A[1], B[1], f), lerp(A[2], B[2], f)] as T;
    }
  }
  return stops[stops.length - 1][1];
}

// ── Time of day: 0 = deep night · 0.5 = blue hour · 0.8 = alpenglow · 1 = day ──
const SKY = {
  horizon: [[0, hex("#070b1f")], [0.5, hex("#2b2f72")], [0.8, hex("#f2a58c")], [1, hex("#cfe0f5")]] as [number, RGB][],
  high:    [[0, hex("#060a24")], [0.5, hex("#151b52")], [0.8, hex("#6f55a8")], [1, hex("#5b93d6")]] as [number, RGB][],
  space:   [[0, hex("#02030a")], [0.5, hex("#05071c")], [0.8, hex("#1d2b70")], [1, hex("#2a66b8")]] as [number, RGB][],
  stars:   [[0, 0.9], [0.5, 0.55], [0.8, 0.08], [1, 0]] as [number, number][],
  // Relief shading ("hillshade") is what makes the snow read as lit form.
  shadow:    [[0, hex("#030718")], [0.5, hex("#0a1036")], [0.8, hex("#2a1f5c")], [1, hex("#1c2d52")]] as [number, RGB][],
  highlight: [[0, hex("#9db8ff")], [0.5, hex("#b9c6ff")], [0.8, hex("#ffb59c")], [1, hex("#ffffff")]] as [number, RGB][],
  sunDir:    [[0, 290], [0.5, 200], [0.8, 100], [1, 130]] as [number, number][],
  relief:    [[0, 0.6], [0.8, 0.55], [1, 0.35]] as [number, number][],
  // Imagery: its brightness is re-coloured through a 4-stop ramp (dark → bright)
  // that drifts moonlit blue → violet → alpenglow, then fades off to true colour.
  tintOp: [[0, 1], [0.8, 1], [1, 0]] as [number, number][],
  ramp: [
    [[0, hex("#0a1433")], [0.5, hex("#0d1440")], [0.8, hex("#1a1440")]],
    [[0, hex("#2c4a9c")], [0.5, hex("#33429a")], [0.8, hex("#4a3f8f")]],
    [[0, hex("#7f9fe6")], [0.5, hex("#8c97e0")], [0.8, hex("#b79ad6")]],
    [[0, hex("#e6efff")], [0.5, hex("#e9e6ff")], [0.8, hex("#ffdcd2")]],
  ] as [number, RGB][][],
};
const RAMP_AT = [0, 0.2, 0.52, 1];
/** Climb progress → time of day: most of the climb is dark, the top third turns. */
const todOf = (p: number) => kf<number>([[0, 0], [0.35, 0], [0.7, 0.5], [0.92, 0.8], [1, 0.88]], p);

type Wx = "clear" | "snow" | "rain";

/** `shell`: the Studio mockup draws its own controls round the frame. `brand`: a logo shown on the reel. */
export default function ClimbReelImpl({ shell = false, brand }: { shell?: boolean; brand?: string }) {
  const f = FEATURED[0];
  const box = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const tRef = useRef(0);
  // URL: ?t=20&paused=1&wx=snow — a fixed, reproducible frame. (Client-only component.)
  const [q] = useState(() => new URLSearchParams(window.location.search));
  const playRef = useRef(!q.get("paused") && !q.get("export"));
  const applyRef = useRef<(t: number) => void>(() => {});
  const loadedRef = useRef(false);
  const slopeRef = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(!q.get("paused") && !q.get("export"));
  const [wx, setWx] = useState<Wx>(() => { const w = q.get("wx"); return w === "snow" || w === "rain" ? w : "clear"; });
  const [err, setErr] = useState("");
  const exportMode = !!q.get("export"); // ?export=1 — bare 9:16 frame, no controls, stepped frame by frame
  const [shown, setShown] = useState(exportMode); // cover lifts once the tiles for the whole climb are in
  const capRef = useRef<HTMLDivElement>(null), cardRef = useRef<HTMLDivElement>(null), cardTxt = useRef<HTMLSpanElement>(null);

  // HUD nodes — written directly each frame (no React re-render at 60fps).
  const hudClimb = useRef<HTMLDivElement>(null), hudHero = useRef<HTMLDivElement>(null);
  const hudEle = useRef<HTMLSpanElement>(null), hudEleM = useRef<HTMLSpanElement>(null);
  const hudGain = useRef<HTMLElement>(null), hudWalk = useRef<HTMLElement>(null), hudClock = useRef<HTMLSpanElement>(null);
  const hudDone = useRef<SVGPathElement>(null), hudDot = useRef<SVGCircleElement>(null);
  const hudScrub = useRef<HTMLInputElement>(null);

  // ── Route maths (to the high point — the climb, not the walk back down) ──
  const full = f.route.flat();
  let hiIdx = 0;
  for (let i = 0; i < full.length; i++) if ((full[i].ele ?? -1e9) > (full[hiIdx].ele ?? -1e9)) hiIdx = i;
  const path = full.slice(0, hiIdx + 1);
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum[i] = cum[i - 1] + distanceM(path[i - 1].lat, path[i - 1].lng, path[i].lat, path[i].lng);
  const total = cum[cum.length - 1] || 1;
  const ele0 = path[0].ele ?? 0, eleTop = path[path.length - 1].ele ?? 0;
  const at = (d: number) => {
    d = clamp(d, 0, total);
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const a = path[i - 1], b = path[i];
    const k = clamp((d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), 0, 1);
    return { lng: lerp(a.lng, b.lng, k), lat: lerp(a.lat, b.lat, k), ele: lerp(a.ele ?? 0, b.ele ?? 0, k) };
  };
  const top = at(total), start = at(0);

  // Camera heading as a smoothed lookup of progress (deterministic → scrub-safe):
  // face the summit for most of the climb, swing onto the trail heading near the top.
  const N = 400;
  const bear: number[] = [];
  for (let i = 0; i <= N; i++) {
    const d = (i / N) * total, pos = at(d), ahead = at(d + Math.max(120, total * 0.06));
    const toTop = bearingBetween(pos.lat, pos.lng, top.lat, top.lng);
    const trail = bearingBetween(pos.lat, pos.lng, ahead.lat, ahead.lng);
    const w = i >= N ? 1 : clamp((i / N - 0.8) / 0.15, 0, 1);
    const b = toTop + angDelta(toTop, trail) * w;
    bear[i] = i ? bear[i - 1] + angDelta(bear[i - 1], b) : b; // unwrapped
  }
  bear[N] = bear[N - 1];
  for (let pass = 0; pass < 3; pass++) {
    const src = bear.slice(), r = 14;
    for (let i = 0; i <= N; i++) {
      let s = 0, n = 0;
      for (let j = Math.max(0, i - r); j <= Math.min(N, i + r); j++) { s += src[j]; n++; }
      bear[i] = s / n;
    }
  }
  const bearingAt = (p: number) => { const x = clamp(p, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return lerp(bear[i], bear[i + 1], x - i); };

  // ── Beats, all computed from the track itself (no invented place names) ──
  // Elevation milestones: where the route crosses each 500 m line.
  const miles: { p: number; lng: number; lat: number; label: string }[] = [];
  for (let m = Math.ceil((ele0 + 150) / 500) * 500; m < eleTop - 100; m += 500) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1].ele ?? 0, b = path[i].ele ?? 0;
      if (a < m && b >= m) {
        const d = cum[i - 1] + ((m - a) / (b - a || 1)) * (cum[i] - cum[i - 1]), pt = at(d);
        miles.push({ p: d / total, lng: pt.lng, lat: pt.lat, label: `${fmt(m)} M · ${fmt(m * FT)} FT` });
        break;
      }
    }
  }
  // Steepest 400 m of walking, and how much of the climb is done at half distance.
  let steepP = 0, steepGrade = 0;
  for (let d = 0; d + 400 <= total; d += 50) {
    const g = (at(d + 400).ele - at(d).ele) / 400;
    if (g > steepGrade) { steepGrade = g; steepP = d / total; }
  }
  const halfGain = (at(total / 2).ele - ele0) / (eleTop - ele0 || 1);
  const captions: { p: number; text: string }[] = [
    { p: 0.01, text: "Headlamps on" },
    { p: 0.5, text: `Halfway by distance · ${Math.round(halfGain * 100)}% of the climb done` },
    { p: steepP, text: `Steepest stretch · ${Math.round(steepGrade * 100)}% grade` },
    { p: 0.71, text: "First light" },
    { p: 0.985, text: "Summit" },
  ].sort((a, b) => a.p - b.p);
  // Photo cards: placeholders until a trip carries real photos at these points.
  const cards = [{ p: 0.3, text: "Your photo here" }, { p: 0.62, text: "Your photo here" }];
  const CAP_HOLD = 0.075, CARD_HOLD = 0.085;

  // Elevation profile for the HUD sparkline (100 × 24 box).
  const PROF = 80;
  const profPts = Array.from({ length: PROF + 1 }, (_, i) => {
    const e = at((i / PROF) * total).ele;
    return [(i / PROF) * 100, 22 - ((e - ele0) / (eleTop - ele0 || 1)) * 20] as [number, number];
  });
  const profD = profPts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");

  useEffect(() => {
    if (!box.current || !TOKEN) return;
    mapboxgl.accessToken = TOKEN;
    const line = { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: path.map((p) => [p.lng, p.lat]) } };
    const empty = { type: "FeatureCollection" as const, features: [] };
    const lum = ["raster-value"];
    const round = { "line-cap": "round" as const, "line-join": "round" as const };

    // A hand-built style (no Mapbox Standard): raw satellite + elevation, so every
    // colour on screen is ours to direct.
    const style = {
      version: 8,
      sources: {
        sat: { type: "raster", url: "mapbox://mapbox.satellite", tileSize: 512 },
        // Second copy on purpose: two raster layers sharing ONE source did not stack
        // on terrain (only the bottom one drew) — found in this spike.
        satTint: { type: "raster", url: "mapbox://mapbox.satellite", tileSize: 512 },
        dem: { type: "raster-dem", url: "mapbox://mapbox.mapbox-terrain-dem-v1", tileSize: 512, maxzoom: 14 },
        shade: { type: "raster-dem", url: "mapbox://mapbox.mapbox-terrain-dem-v1", tileSize: 512, maxzoom: 14 },
        route: { type: "geojson", data: line, lineMetrics: true },
        head: { type: "geojson", data: empty },
        lamps: { type: "geojson", data: empty },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#05060a" } },
        { id: "sat-day", type: "raster", source: "sat", paint: { "raster-fade-duration": exportMode ? 0 : 250 } },
        { id: "sat-tint", type: "raster", source: "satTint", paint: {
          "raster-fade-duration": exportMode ? 0 : 250, "raster-color-mix": [0.2126, 0.7152, 0.0722, 0], "raster-color-range": [0, 1],
          "raster-color": ["interpolate", ["linear"], lum, 0, "#0a1433", 0.2, "#2c4a9c", 0.52, "#7f9fe6", 1, "#e6efff"] } },
        { id: "relief", type: "hillshade", source: "shade", paint: { "hillshade-illumination-anchor": "map", "hillshade-exaggeration": 0.6 } },
        { id: "route-ahead", type: "line", source: "route", layout: round, paint: { "line-color": "#ffffff", "line-width": 1.4, "line-opacity": 0.5, "line-emissive-strength": 1 } },
        { id: "route-glow", type: "line", source: "route", layout: round, paint: { "line-color": ACCENT, "line-width": 12, "line-blur": 9, "line-opacity": 0.4, "line-emissive-strength": 1, "line-trim-offset": [0, 1] } },
        { id: "route-done", type: "line", source: "route", layout: round, paint: { "line-color": ACCENT, "line-width": 4.2, "line-emissive-strength": 1, "line-trim-offset": [0, 1] } },
        { id: "lamp-pool", type: "circle", source: "lamps", paint: { "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 12, 2.2, 16, 35], "circle-blur": 1, "circle-color": "#ffd98a", "circle-opacity": ["*", ["get", "o"], 0.3], "circle-emissive-strength": 1, "circle-pitch-alignment": "map" } },
        { id: "head-pool", type: "circle", source: "head", paint: { "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 12, 5, 16, 80], "circle-blur": 1, "circle-color": "#ffe9a8", "circle-opacity": ["*", ["get", "n"], 0.34], "circle-emissive-strength": 1, "circle-pitch-alignment": "map" } },
        { id: "lamp-glow", type: "circle", source: "lamps", paint: { "circle-radius": 9, "circle-blur": 1, "circle-color": LAMP, "circle-opacity": ["*", ["get", "o"], 0.6], "circle-emissive-strength": 1, "circle-pitch-alignment": "viewport" } },
        { id: "lamp-core", type: "circle", source: "lamps", paint: { "circle-radius": 2.1, "circle-color": "#fffbe8", "circle-opacity": ["get", "o"], "circle-emissive-strength": 1, "circle-pitch-alignment": "viewport" } },
        { id: "head-glow", type: "circle", source: "head", paint: { "circle-radius": 18, "circle-blur": 1, "circle-color": ACCENT, "circle-opacity": ["*", ["get", "o"], 0.75], "circle-emissive-strength": 1, "circle-pitch-alignment": "viewport" } },
        { id: "head-core", type: "circle", source: "head", paint: { "circle-radius": 4.2, "circle-color": "#fdfff2", "circle-opacity": ["get", "o"], "circle-emissive-strength": 1, "circle-pitch-alignment": "viewport" } },
      ],
      terrain: { source: "dem", exaggeration: 1.3 },
    } as unknown as mapboxgl.StyleSpecification;

    const map = new mapboxgl.Map({
      container: box.current, style,
      center: [start.lng, start.lat], zoom: 12, pitch: 60, maxPitch: 85,
      projection: { name: "globe" }, interactive: false, fadeDuration: 0,
    });
    mapRef.current = map;
    map.on("error", (e) => {
      const status = (e as { error?: { status?: number; message?: string } }).error?.status;
      if (status === 401 || status === 403) setErr("Mapbox rejected the token for this origin.");
      else console.warn("[climb-spike]", (e as { error?: unknown }).error);
    });

    // ── Camera poses ──
    const H = () => frameRef.current?.clientHeight || 800;
    const mid = at(total * 0.55);
    const span = distanceM(start.lat, start.lng, top.lat, top.lng);
    const heroPose = () => {
      const mpp = (span * 0.42) / (0.3 * H());
      return {
        lng: mid.lng, lat: mid.lat, bearing: bearingBetween(start.lat, start.lng, top.lat, top.lng) - 12,
        pitch: 71, zoom: Math.log2((78271.5 * Math.cos((mid.lat * Math.PI) / 180)) / mpp), pad: 0.46,
      };
    };
    const climbPose = (p: number) => {
      const pos = at(p * total);
      return { lng: pos.lng, lat: pos.lat, bearing: bearingAt(p), pitch: lerp(76, 79, p), zoom: lerp(13.7, 14.9, p), pad: 0.56 };
    };
    type Pose = ReturnType<typeof climbPose>;
    const mix = (a: Pose, b: Pose, u: number): Pose => ({
      lng: lerp(a.lng, b.lng, u), lat: lerp(a.lat, b.lat, u), bearing: a.bearing + angDelta(a.bearing, b.bearing) * u,
      pitch: lerp(a.pitch, b.pitch, u), zoom: lerp(a.zoom, b.zoom, u), pad: lerp(a.pad, b.pad, u),
    });

    // Mapbox owns a marker element's own opacity (it fades markers behind terrain),
    // so ours goes on an inner wrapper.
    const pin = (label: string, cls: string, lng: number, lat: number) => {
      const el = document.createElement("div"), inner = document.createElement("div");
      inner.className = "climb-pin " + cls;
      inner.append(document.createElement("i"), Object.assign(document.createElement("span"), { textContent: label }));
      inner.style.opacity = "0";
      el.append(inner);
      new mapboxgl.Marker({ element: el, anchor: "left", offset: [-4, 0] }).setLngLat([lng, lat]).addTo(map);
      return inner;
    };
    const milePins = miles.map((m) => ({ ...m, el: pin(m.label, "climb-pin--mile", m.lng, m.lat) }));
    // Named peaks around the summit, from the app's own OpenStreetMap peaks route.
    // If that lookup is down, there are simply no horizon labels.
    let peakPins: HTMLElement[] = [];
    fetch(`/api/peaks?lat=${top.lat.toFixed(4)}&lng=${top.lng.toFixed(4)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { peaks?: { name: string; ele: number | null; lat: number; lng: number }[] } | null) => {
        if (dead || !j?.peaks) return;
        peakPins = j.peaks
          .filter((k) => distanceM(k.lat, k.lng, top.lat, top.lng) > 2500 && (k.ele ?? 0) > 3000)
          .slice(0, 4)
          .map((k) => pin(k.name, "climb-pin--peak", k.lng, k.lat));
      })
      .catch(() => {});

    let lastTod = -1;
    const atmosphere = (tod: number) => {
      if (Math.abs(tod - lastTod) < 0.002) return;
      lastTod = tod;
      map.setFog({
        range: [0.8, 9], color: css(kf(SKY.horizon, tod)), "high-color": css(kf(SKY.high, tod)),
        "space-color": css(kf(SKY.space, tod)), "horizon-blend": 0.08, "star-intensity": kf(SKY.stars, tod),
      });
      const tintOp = kf(SKY.tintOp, tod);
      map.setPaintProperty("sat-tint", "raster-opacity", tintOp);
      map.setPaintProperty("sat-day", "raster-opacity", tintOp >= 1 ? 0 : 1);
      map.setPaintProperty("bg", "background-color", css(kf(SKY.ramp[1], tod)));
      map.setPaintProperty("sat-tint", "raster-color", ["interpolate", ["linear"], ["raster-value"],
        ...SKY.ramp.flatMap((stops, i) => [RAMP_AT[i], css(kf(stops, tod))])] as unknown as mapboxgl.ExpressionSpecification);
      map.setPaintProperty("relief", "hillshade-shadow-color", css(kf(SKY.shadow, tod)));
      map.setPaintProperty("relief", "hillshade-highlight-color", css(kf(SKY.highlight, tod)));
      map.setPaintProperty("relief", "hillshade-accent-color", css(kf(SKY.shadow, tod)));
      map.setPaintProperty("relief", "hillshade-illumination-direction", kf(SKY.sunDir, tod));
      map.setPaintProperty("relief", "hillshade-exaggeration", kf(SKY.relief, tod));
    };

    // Headlamps: rope teams a fixed walk ahead of the head, in twos and threes.
    const LAMPS = [70, 96, 215, 242, 268, 430, 458, 650, 676, 910];

    let ready = false, warmed = false, dead = false;
    const apply = (t: number) => {
      if (!ready) return;
      t = clamp(t, 0, TOTAL);
      let p: number, shown: number, tod: number, pose: Pose, heroOp: number, climbOp: number, lampK: number;
      if (t < HERO) {
        p = 1; shown = 1; tod = 1; pose = heroPose(); heroOp = 1; climbOp = 0; lampK = 0;
      } else if (t < HERO + FALL) {
        const u = ease((t - HERO) / FALL);
        p = 0; shown = 1 - u; tod = 1 - u; pose = mix(heroPose(), climbPose(0), u);
        heroOp = clamp(1 - u * 2, 0, 1); climbOp = clamp(u * 2 - 1, 0, 1); lampK = u;
      } else if (t < HERO + FALL + CLIMB) {
        const u = (t - HERO - FALL) / CLIMB;
        p = progressAt(u); // near-constant pace, soft ends
        shown = p; tod = todOf(p); pose = climbPose(p); heroOp = 0; climbOp = 1; lampK = 1;
      } else {
        const u = ease((t - HERO - FALL - CLIMB) / OUT);
        p = 1; shown = 1; tod = lerp(todOf(1), 1, u); pose = mix(climbPose(1), heroPose(), u);
        heroOp = clamp(u * 2 - 1, 0, 1); climbOp = clamp(1 - u * 2, 0, 1); lampK = 0;
      }

      map.jumpTo({ center: [pose.lng, pose.lat], bearing: pose.bearing, pitch: pose.pitch, zoom: pose.zoom, padding: { top: H() * pose.pad, bottom: 0, left: 0, right: 0 } });
      atmosphere(tod);

      // Route: everything past `shown` is trimmed off the bright line.
      const trim: [number, number] = [clamp(shown, 0, 1), 1];
      map.setPaintProperty("route-done", "line-trim-offset", trim);
      map.setPaintProperty("route-glow", "line-trim-offset", trim);

      const d = p * total, head = at(d);
      const night = clamp(1 - (tod - 0.45) / 0.4, 0, 1) * lampK; // lamps fade as the light comes
      (map.getSource("head") as mapboxgl.GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: [{ type: "Feature", properties: { o: climbOp, n: night * climbOp }, geometry: { type: "Point", coordinates: [head.lng, head.lat] } }],
      });
      (map.getSource("lamps") as mapboxgl.GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: LAMPS.filter((off) => d + off < total).map((off, i) => {
          const q = at(d + off + Math.sin(t * 0.9 + i * 1.7) * 6); // each party drifts a little
          const twinkle = 0.78 + 0.22 * Math.sin(t * 5.3 + i * 2.1);
          return { type: "Feature" as const, properties: { o: night * twinkle }, geometry: { type: "Point" as const, coordinates: [q.lng, q.lat] } };
        }),
      });

      // Milestones show as they come up the trail, peaks once the horizon opens.
      for (const m of milePins) {
        const ahead = m.p - p;
        m.el.style.opacity = String(climbOp * clamp(Math.min((0.2 - ahead) / 0.05, (ahead + 0.04) / 0.03), 0, 1));
      }
      const peakOp = String(climbOp * clamp((p - 0.86) / 0.06, 0, 1));
      for (const el of peakPins) el.style.opacity = peakOp;

      const cap = captions.filter((c) => p >= c.p && p < c.p + CAP_HOLD).pop();
      if (capRef.current) {
        const k = cap ? Math.min((p - cap.p) / 0.008, (cap.p + CAP_HOLD - p) / 0.012, 1) : 0;
        if (cap) capRef.current.textContent = cap.text;
        capRef.current.style.opacity = String(climbOp * clamp(k, 0, 1));
        capRef.current.style.transform = `translateY(${(1 - clamp(k, 0, 1)) * 1.2}cqw)`;
      }
      const card = cards.find((c) => p >= c.p && p < c.p + CARD_HOLD);
      if (cardRef.current) {
        const k = card ? clamp(Math.min((p - card.p) / 0.01, (card.p + CARD_HOLD - p) / 0.01), 0, 1) : 0;
        const pop = k < 1 ? 1 - (1 - k) ** 3 : 1; // quick settle, like a print dropped on a table
        if (card && cardTxt.current) cardTxt.current.textContent = card.text;
        cardRef.current.style.opacity = String(climbOp * k);
        cardRef.current.style.transform = `rotate(${lerp(-9, -3, pop)}deg) scale(${lerp(0.7, 1, pop)})`;
      }

      // HUD
      if (hudHero.current) hudHero.current.style.opacity = String(heroOp);
      if (hudClimb.current) hudClimb.current.style.opacity = String(climbOp);
      if (hudEle.current) hudEle.current.textContent = fmt(head.ele * FT);
      if (hudEleM.current) hudEleM.current.textContent = `${fmt(head.ele)} M`;
      if (hudGain.current) hudGain.current.textContent = `+${fmt((head.ele - ele0) * FT)} FT`;
      if (hudWalk.current) hudWalk.current.textContent = `${(d / MI).toFixed(1)} MI`;
      if (slopeRef.current) {
        const a = at(d - 60), b = at(d + 60), run = Math.min(total, d + 60) - Math.max(0, d - 60) || 1;
        slopeRef.current.textContent = `${Math.max(0, Math.round((Math.atan((b.ele - a.ele) / run) * 180) / Math.PI))}°`;
      }
      if (hudClock.current) {
        const mins = 60 + p * 365; // 1:00 AM at the trailhead → sunrise on top
        const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
        hudClock.current.textContent = `${h}:${String(m).padStart(2, "0")} AM`;
      }
      const x = p * PROF, i = Math.min(PROF - 1, Math.floor(x)), k = x - i;
      const dx = lerp(profPts[i][0], profPts[i + 1][0], k).toFixed(2), dy = lerp(profPts[i][1], profPts[i + 1][1], k).toFixed(2);
      hudDone.current?.setAttribute("d", profPts.slice(0, i + 1).map(([a, b], j) => `${j ? "L" : "M"}${a.toFixed(2)} ${b.toFixed(2)}`).join(" ") + ` L${dx} ${dy}`);
      hudDot.current?.setAttribute("cx", dx);
      hudDot.current?.setAttribute("cy", dy);
      if (warmed && hudScrub.current && document.activeElement !== hudScrub.current) hudScrub.current.value = String(t);
    };
    applyRef.current = (t) => { tRef.current = clamp(t, 0, TOTAL); apply(tRef.current); };

    if (q.get("t")) tRef.current = clamp(Number(q.get("t")) || 0, 0, TOTAL);

    let raf = 0, last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (warmed && playRef.current) { tRef.current = (tRef.current + dt) % TOTAL; apply(tRef.current); }
      raf = requestAnimationFrame(tick);
    };
    // Loading: the cover lifts as soon as the FIRST frame's tiles are in. The rest
    // of the climb is then fetched silently (Mapbox `preloadOnly`: load the tiles a
    // camera position needs without moving the view), while the title is on screen.
    // Without this, tiles arrive as visible squares once the camera is moving.
    const settle = (ms: number) => new Promise<void>((res) => {
      let done = false;
      const fin = () => { if (!done) { done = true; res(); } };
      map.once("idle", fin); setTimeout(fin, ms);
    });
    const warmUp = async () => {
      apply(tRef.current);
      await settle(5000);
      if (dead) return;
      warmed = true; last = 0;
      setShown(true);
      for (let i = 0; i <= 12 && !dead; i++) {
        const c = climbPose(i / 12);
        try {
          map.jumpTo({ center: [c.lng, c.lat], bearing: c.bearing, pitch: c.pitch, zoom: c.zoom, padding: { top: H() * c.pad, bottom: 0, left: 0, right: 0 }, preloadOnly: true });
        } catch (e) { console.warn("[climb-spike] preload", e); }
        await new Promise((r) => setTimeout(r, 200));
      }
    };
    map.on("load", () => {
      loadedRef.current = true;
      ready = true; raf = requestAnimationFrame(tick);
      if (exportMode) { warmed = true; apply(0); } else void warmUp();
    });

    // Debug handle for scripted frames: __climb.seek(20)
    (window as unknown as { __climb?: unknown }).__climb = {
      total: TOTAL, map,
      /** Export: draw the instant `t`, resolve when its tiles are in and it has painted. */
      frame: async (t: number) => {
        playRef.current = false;
        applyRef.current(t);
        await settle(5000);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return ready;
      },
      seek: (t: number) => { playRef.current = false; setPlaying(false); applyRef.current(t); },
      play: () => { playRef.current = true; setPlaying(true); },
      pause: () => { playRef.current = false; setPlaying(false); },
      t: () => tRef.current,
      playing: () => playRef.current,
      setWx: (w: Wx) => setWx(w),
      // Every beat with the second it lands on, for a timeline.
      beats: [
        ...miles.map((m) => ({ t: timeOfProgress(m.p), kind: "milestone", label: m.label })),
        ...captions.map((c) => ({ t: timeOfProgress(c.p), kind: "caption", label: c.text })),
        ...cards.map((c) => ({ t: timeOfProgress(c.p), kind: "photo", label: c.text })),
      ].sort((a, b) => a.t - b.t),
      phases: [
        { t: 0, label: "Title" }, { t: HERO + FALL, label: "Climb" }, { t: HERO + FALL + CLIMB, label: "Sunrise" },
      ],
    };

    return () => { dead = true; cancelAnimationFrame(raf); mapRef.current = null; map.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Weather — Mapbox's built-in particle snow and rain.
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    const run = () => {
      try {
        map.setSnow(wx === "snow" ? {
          density: 0.85, intensity: 1, "center-thinning": 0.1, direction: [0, 50], opacity: 1,
          color: "#ffffff", "flake-size": 0.71, vignette: 0.3, "vignette-color": "#ffffff",
        } : (null as unknown as undefined));
        map.setRain(wx === "rain" ? {
          density: 0.5, intensity: 1, color: "#a8adbc", opacity: 0.7, vignette: 1, "vignette-color": "#464646",
          direction: [0, 80], "droplet-size": [2.6, 18.2], "distortion-strength": 0.7, "center-thinning": 0,
        } : (null as unknown as undefined));
      } catch (e) { console.warn("[climb-spike] weather", e); }
    };
    // NOT isStyleLoaded(): that is false whenever a source is mid-update, which is
    // all through playback, so the switch silently did nothing.
    if (map.loaded() || loadedRef.current) run(); else map.once("load", () => { loadedRef.current = true; run(); });
  }, [wx]);

  const toggle = () => { playRef.current = !playRef.current; setPlaying(playRef.current); };

  if (!TOKEN) return <div className="climb-stage"><p className="climb-note">3D needs a Mapbox key (NEXT_PUBLIC_MAPBOX_TOKEN).</p></div>;

  return (
    <div className={"climb-stage" + (exportMode ? " climb-stage--export" : "") + (shell ? " climb-stage--shell" : "")} style={{ "--climb-accent": ACCENT } as React.CSSProperties}>
      <div className="climb-frame" ref={frameRef}>
        <div className="climb-map" ref={box} />

        <div className="climb-hero" ref={hudHero}>
          <div className="climb-kicker">Trailhead to summit · one night</div>
          <h1>{f.title.split(" — ")[0]}</h1>
          <dl>
            <div><dt>Summit</dt><dd>{fmt(eleTop * FT)} FT</dd></div>
            <div><dt>Climb</dt><dd>+{fmt((eleTop - ele0) * FT)} FT</dd></div>
            <div><dt>Distance</dt><dd>{(total / MI).toFixed(1)} MI <small>one way</small></dd></div>
          </dl>
        </div>

        <div className="climb-hud" ref={hudClimb} style={{ opacity: 0 }}>
          <div className="climb-kicker">{f.region} <span className="climb-clock" ref={hudClock}>1:00 AM</span></div>
          <div className="climb-ele"><span ref={hudEle}>0</span><small>FT</small></div>
          <div className="climb-sub"><span ref={hudEleM}>0 M</span> · Gained <b ref={hudGain}>+0 FT</b> · Walked <b ref={hudWalk}>0.0 MI</b></div>
          <div className="climb-row">
          <svg className="climb-profile" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
            <path d={profD} className="climb-profile-base" />
            <path d="M0 22" className="climb-profile-done" ref={hudDone} />
            <circle r="1.1" className="climb-profile-dot" ref={hudDot} />
          </svg>
          <div className="climb-slope"><span>Slope</span><b ref={slopeRef}>0°</b></div>
          </div>
          <div className="climb-cap" ref={capRef} style={{ opacity: 0 }} />
        </div>

        <div className="climb-card" ref={cardRef} style={{ opacity: 0 }}><span ref={cardTxt} /></div>

        <div className={"climb-cover" + (shown ? " is-off" : "")} aria-hidden={shown}>
          <span>Lifting the mountain</span>
          <i><span /></i>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        {brand && <img className="climb-brand" src={brand} alt="" />}

        {err && <div className="climb-note">{err}</div>}
      </div>

      <div className="climb-controls">
        <button onClick={toggle}>{playing ? "Pause" : "Play"}</button>
        <input ref={hudScrub} type="range" min={0} max={TOTAL} step={0.05} defaultValue={0} aria-label="Scrub the reel"
          onInput={(e) => { playRef.current = false; setPlaying(false); applyRef.current(Number(e.currentTarget.value)); }} />
        <select value={wx} onChange={(e) => setWx(e.target.value as Wx)} aria-label="Weather">
          <option value="clear">Clear</option><option value="snow">Snow</option><option value="rain">Rain</option>
        </select>
        <span>spike · throwaway</span>
      </div>
    </div>
  );
}
