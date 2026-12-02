// The reel's map: the hand-built Mapbox style from the night-climb spike, and paintFrame,
// which draws one ReelFrame on it. No timing lives here: the frame says what to show.
import type mapboxgl from "mapbox-gl";
import { fitZoom, framePadding } from "@/lib/reel/camera";
import { RAMP_AT, skyAt, type RGB } from "@/lib/reel/sky";
import type { Track } from "@/lib/reel/track";
import type { ReelConfig, ReelFrame } from "@/lib/reel/types";

/** Warm headlamp white: the lamps stay this colour whatever the trip's colour. */
export const LAMP = "#fff1c2";
const TERRAIN_EXAGGERATION = 1.3;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const css = (c: RGB) => `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`;

/**
 * Raw satellite + elevation, no Mapbox Standard, so every colour on screen is ours to direct.
 * `fadeMs` is 0 in export so a captured frame never holds a half-faded tile.
 */
export function reelStyle(track: Track, color: string, fadeMs: number): mapboxgl.StyleSpecification {
  const line = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: track.points.map((p) => [p.lng, p.lat]) } };
  const empty = { type: "FeatureCollection", features: [] };
  const round = { "line-cap": "round", "line-join": "round" };
  return {
    version: 8,
    sources: {
      sat: { type: "raster", url: "mapbox://mapbox.satellite", tileSize: 512 },
      // A second copy on purpose: two raster layers sharing ONE source did not stack on terrain.
      satTint: { type: "raster", url: "mapbox://mapbox.satellite", tileSize: 512 },
      dem: { type: "raster-dem", url: "mapbox://mapbox.mapbox-terrain-dem-v1", tileSize: 512, maxzoom: 14 },
      shade: { type: "raster-dem", url: "mapbox://mapbox.mapbox-terrain-dem-v1", tileSize: 512, maxzoom: 14 },
      route: { type: "geojson", data: line, lineMetrics: true },
      head: { type: "geojson", data: empty },
      lamps: { type: "geojson", data: empty },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#05060a" } },
      { id: "sat-day", type: "raster", source: "sat", paint: { "raster-fade-duration": fadeMs } },
      { id: "sat-tint", type: "raster", source: "satTint", paint: {
        "raster-fade-duration": fadeMs, "raster-color-mix": [0.2126, 0.7152, 0.0722, 0], "raster-color-range": [0, 1],
        "raster-color": ["interpolate", ["linear"], ["raster-value"], 0, "#0a1433", 0.2, "#2c4a9c", 0.52, "#7f9fe6", 1, "#e6efff"] } },
      { id: "relief", type: "hillshade", source: "shade", paint: { "hillshade-illumination-anchor": "map", "hillshade-exaggeration": 0.6 } },
      { id: "route-ahead", type: "line", source: "route", layout: round, paint: { "line-color": "#ffffff", "line-width": 1.4, "line-opacity": 0.5, "line-emissive-strength": 1 } },
      { id: "route-glow", type: "line", source: "route", layout: round, paint: { "line-color": color, "line-width": 12, "line-blur": 9, "line-opacity": 0.4, "line-emissive-strength": 1, "line-trim-offset": [0, 1] } },
      { id: "route-done", type: "line", source: "route", layout: round, paint: { "line-color": color, "line-width": 4.2, "line-emissive-strength": 1, "line-trim-offset": [0, 1] } },
      { id: "lamp-pool", type: "circle", source: "lamps", paint: { "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 12, 2.2, 16, 35], "circle-blur": 1, "circle-color": "#ffd98a", "circle-opacity": ["*", ["get", "o"], 0.3], "circle-emissive-strength": 1, "circle-pitch-alignment": "map" } },
      { id: "head-pool", type: "circle", source: "head", paint: { "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 12, 5, 16, 80], "circle-blur": 1, "circle-color": "#ffe9a8", "circle-opacity": ["*", ["get", "n"], 0.34], "circle-emissive-strength": 1, "circle-pitch-alignment": "map" } },
      { id: "lamp-glow", type: "circle", source: "lamps", paint: { "circle-radius": 9, "circle-blur": 1, "circle-color": LAMP, "circle-opacity": ["*", ["get", "o"], 0.6], "circle-emissive-strength": 1, "circle-pitch-alignment": "viewport" } },
      { id: "lamp-core", type: "circle", source: "lamps", paint: { "circle-radius": 2.1, "circle-color": "#fffbe8", "circle-opacity": ["get", "o"], "circle-emissive-strength": 1, "circle-pitch-alignment": "viewport" } },
      { id: "head-glow", type: "circle", source: "head", paint: { "circle-radius": 18, "circle-blur": 1, "circle-color": color, "circle-opacity": ["*", ["get", "o"], 0.75], "circle-emissive-strength": 1, "circle-pitch-alignment": "viewport" } },
      { id: "head-core", type: "circle", source: "head", paint: { "circle-radius": 4.2, "circle-color": "#fdfff2", "circle-opacity": ["get", "o"], "circle-emissive-strength": 1, "circle-pitch-alignment": "viewport" } },
    ],
    terrain: { source: "dem", exaggeration: TERRAIN_EXAGGERATION },
  } as unknown as mapboxgl.StyleSpecification;
}

/** The trip's colour on the route and the head; set without rebuilding the map. */
export function setRouteColor(map: mapboxgl.Map, color: string) {
  for (const id of ["route-glow", "route-done", "head-glow"]) {
    map.setPaintProperty(id, id === "head-glow" ? "circle-color" : "line-color", color);
  }
}

/** What paintFrame remembers between frames, so the sky is only re-set when it changed. */
export type PaintContext = { heightPx: number; widthPx: number; headlamps: boolean; lastTod: number; lastLight: number };
export const createPaintContext = (headlamps: boolean): PaintContext => ({ heightPx: 800, widthPx: 450, headlamps, lastTod: -1, lastLight: -1 });

/** Sky, fog, imagery tint and relief for one time of day. `lightDeg` is the hillshade light direction. */
function atmosphere(map: mapboxgl.Map, ctx: PaintContext, tod: number, lightDeg: number) {
  if (Math.abs(tod - ctx.lastTod) < 0.002 && Math.abs(lightDeg - ctx.lastLight) < 0.5) return;
  ctx.lastTod = tod; ctx.lastLight = lightDeg;
  const sky = skyAt(tod);
  map.setFog({
    range: [0.8, 9], color: css(sky.horizon), "high-color": css(sky.high),
    "space-color": css(sky.space), "horizon-blend": 0.08, "star-intensity": sky.stars,
  });
  map.setPaintProperty("sat-tint", "raster-opacity", sky.tintOpacity);
  map.setPaintProperty("sat-day", "raster-opacity", sky.tintOpacity >= 1 ? 0 : 1);
  map.setPaintProperty("bg", "background-color", css(sky.ramp[1]));
  map.setPaintProperty("sat-tint", "raster-color", ["interpolate", ["linear"], ["raster-value"],
    ...sky.ramp.flatMap((c, i) => [RAMP_AT[i], css(c)])] as unknown as mapboxgl.ExpressionSpecification);
  map.setPaintProperty("relief", "hillshade-shadow-color", css(sky.shadow));
  map.setPaintProperty("relief", "hillshade-highlight-color", css(sky.highlight));
  map.setPaintProperty("relief", "hillshade-accent-color", css(sky.shadow));
  map.setPaintProperty("relief", "hillshade-illumination-direction", lightDeg);
  map.setPaintProperty("relief", "hillshade-exaggeration", sky.relief);
}

/** The zoom a camera means on this screen (see ReelCamera: the title shot fits a ground span). */
export function zoomFor(cam: ReelFrame["camera"], heightPx: number): number {
  if (cam.fitM === undefined) return cam.zoom ?? 12;
  const fitZ = fitZoom(cam.fitM, cam.lat, heightPx);
  return lerp(cam.zoom ?? fitZ, fitZ, cam.fitShare ?? 1);
}

/**
 * Camera options for a frame, shared by painting and by the tile preload. In a frame wider than
 * 9:16 the left padding moves the head out from under the title and HUD (leftPad, camera.ts), unless
 * the pose keeps it mid-frame (the fly-by camera, framePadding).
 */
export function cameraFor(cam: ReelFrame["camera"], heightPx: number, widthPx: number) {
  return {
    center: [cam.lng, cam.lat] as [number, number], bearing: cam.bearing, pitch: cam.pitch, zoom: zoomFor(cam, heightPx),
    padding: framePadding(cam, widthPx, heightPx),
  };
}

type Feature = { type: "Feature"; properties: Record<string, number>; geometry: { type: "Point"; coordinates: [number, number] } };
const point = (lng: number, lat: number, properties: Record<string, number>): Feature => ({ type: "Feature", properties, geometry: { type: "Point", coordinates: [lng, lat] } });
const METRES_PER_DEG = 111320;

/** Draw one instant of the reel on the map. */
export function paintFrame(map: mapboxgl.Map, frame: ReelFrame, ctx: PaintContext) {
  map.jumpTo(cameraFor(frame.camera, ctx.heightPx, ctx.widthPx));
  atmosphere(map, ctx, frame.tod, frame.sunAzimuthDeg ?? skyAt(frame.tod).sunDir);

  // Everything past the drawn share of the route is trimmed off the bright line.
  const trim: [number, number] = [clamp(frame.progress), 1];
  map.setPaintProperty("route-done", "line-trim-offset", trim);
  map.setPaintProperty("route-glow", "line-trim-offset", trim);

  // The climber's own headlamp pool fades as the light comes, like the parties ahead.
  const night = ctx.headlamps ? clamp(1 - (frame.tod - 0.45) / 0.4) * frame.hudOpacity : 0;
  (map.getSource("head") as mapboxgl.GeoJSONSource | undefined)?.setData({
    type: "FeatureCollection", features: [point(frame.head.lng, frame.head.lat, { o: frame.hudOpacity, n: night })],
  });

  const lamps = frame.lamps.map((l) => point(l.lng, l.lat, { o: l.strength }));
  // The summit moment: the rope teams arrive one by one and gather in a small ring round the top.
  const arrived = frame.summit?.lampsArrived ?? 0;
  for (let i = 0; i < arrived; i++) {
    const a = (i / 10) * Math.PI * 2, r = 10 + (i % 3) * 5; // metres
    const dLat = (Math.cos(a) * r) / METRES_PER_DEG, dLng = (Math.sin(a) * r) / (METRES_PER_DEG * Math.cos((frame.head.lat * Math.PI) / 180));
    lamps.push(point(frame.head.lng + dLng, frame.head.lat + dLat, { o: 0.85 }));
  }
  (map.getSource("lamps") as mapboxgl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: lamps });
}

/** Mapbox's built-in particle snow and rain; "clear" (or unset) removes both. */
export function setWeather(map: mapboxgl.Map, weather: ReelConfig["weather"]) {
  try {
    map.setSnow(weather === "snow" ? {
      density: 0.85, intensity: 1, "center-thinning": 0.1, direction: [0, 50], opacity: 1,
      color: "#ffffff", "flake-size": 0.71, vignette: 0.3, "vignette-color": "#ffffff",
    } : (null as unknown as undefined));
    map.setRain(weather === "rain" ? {
      density: 0.5, intensity: 1, color: "#a8adbc", opacity: 0.7, vignette: 1, "vignette-color": "#464646",
      direction: [0, 80], "droplet-size": [2.6, 18.2], "distortion-strength": 0.7, "center-thinning": 0,
    } : (null as unknown as undefined));
  } catch (e) { console.warn("[reel] weather", e); }
}
