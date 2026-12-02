// The reel's sky: colours as a pure function of time of day. Ported unchanged
// from the night-climb spike so the look the spike proved is the look we ship.
import type { ReelStory } from "./types";

export type RGB = [number, number, number];

export type Sky = {
  horizon: RGB; high: RGB; space: RGB; stars: number; sunDir: number;
  shadow: RGB; highlight: RGB; relief: number; tintOpacity: number;
  ramp: [RGB, RGB, RGB, RGB];
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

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

// Time of day: 0 = deep night · 0.5 = blue hour · 0.8 = alpenglow · 1 = day.
const SKY = {
  horizon: [[0, hex("#070b1f")], [0.5, hex("#2b2f72")], [0.8, hex("#f2a58c")], [1, hex("#cfe0f5")]] as [number, RGB][],
  high:    [[0, hex("#060a24")], [0.5, hex("#151b52")], [0.8, hex("#6f55a8")], [1, hex("#5b93d6")]] as [number, RGB][],
  space:   [[0, hex("#02030a")], [0.5, hex("#05071c")], [0.8, hex("#1d2b70")], [1, hex("#2a66b8")]] as [number, RGB][],
  stars:   [[0, 0.9], [0.5, 0.55], [0.8, 0.08], [1, 0]] as [number, number][],
  // Hillshade light direction in degrees (Mapbox illumination-direction, 0 = north); used when the real sun is not known.
  sunDir:    [[0, 290], [0.5, 200], [0.8, 100], [1, 130]] as [number, number][],
  // Relief shading ("hillshade") is what makes the snow read as lit form.
  shadow:    [[0, hex("#030718")], [0.5, hex("#0a1036")], [0.8, hex("#2a1f5c")], [1, hex("#1c2d52")]] as [number, RGB][],
  highlight: [[0, hex("#9db8ff")], [0.5, hex("#b9c6ff")], [0.8, hex("#ffb59c")], [1, hex("#ffffff")]] as [number, RGB][],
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

/** Where each of the four ramp colours sits along the imagery's brightness (0..1). */
export const RAMP_AT = [0, 0.2, 0.52, 1];

/** Climb progress → time of day: most of the climb is dark, the top third turns. */
const todOf = (p: number) => kf<number>([[0, 0], [0.35, 0], [0.7, 0.5], [0.92, 0.8], [1, 0.88]], p);

export function skyAt(tod: number): Sky {
  return {
    horizon: kf(SKY.horizon, tod),
    high: kf(SKY.high, tod),
    space: kf(SKY.space, tod),
    stars: kf(SKY.stars, tod),
    sunDir: kf(SKY.sunDir, tod),
    shadow: kf(SKY.shadow, tod),
    highlight: kf(SKY.highlight, tod),
    relief: kf(SKY.relief, tod),
    tintOpacity: kf(SKY.tintOp, tod),
    ramp: SKY.ramp.map((stops) => kf(stops, tod)) as Sky["ramp"],
  };
}

/** A "day" story stays in daylight; an alpine start follows the spike's curve. */
export function todForStory(story: ReelStory, p: number): number {
  return story === "day" ? 1 : todOf(p);
}

/** The real sun's height (degrees) → the same 0..1 scale: dark by -12°, daylight by +8°. */
export function todFromSunAltitude(deg: number): number {
  return kf<number>([[-12, 0], [-6, 0.5], [0, 0.8], [8, 1]], deg);
}
