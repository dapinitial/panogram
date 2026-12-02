import type { IntroLevel } from "../fly-tour";
import type { Beat } from "./beats";
import type { TrackPoint } from "./track";

export type ReelStory = "alpine-start" | "day";

// Per-trip reel settings, stored inside trips.fly.reel (no schema change).
export type ReelConfig = {
  story?: ReelStory; span?: "to-high-point" | "full";
  date?: string; startClock?: string; summitClock?: string; utcOffsetMin?: number;
  weather?: "clear" | "snow" | "rain"; units?: "imperial" | "metric" | "both";
  headlamps?: boolean; autoBeats?: boolean; kicker?: string;
  opening?: IntroLevel; summitMoment?: boolean; confetti?: boolean;
  unplacedPhotos?: string[];
  // A photo's optional link out (the photo's URL → an https address where the rest is hosted): the
  // card shows "See more ↗" while that photo is on it. Checked again where drawn (photo-links.ts).
  photoLinks?: Record<string, string>;
  // "reel": the trip's embed (/embed/<slug>) plays the reel instead of the fly-by. Only the
  // Studio's "Reel style" switch writes it; off removes the key (see embed-view.ts).
  defaultView?: "reel";
  // "flyby": the reel flies the fly-by's camera (camera-flyby.ts) under the same overlay. Absent is
  // the reel's own camera ("Close" in the Studio); only the Studio's Camera pills write it.
  camera?: "flyby";
};

export const REEL_DEFAULTS = {
  span: "to-high-point", weather: "clear", units: "both", headlamps: true,
  autoBeats: true, opening: "area", summitMoment: true, confetti: false,
} as const;

export const MAX_PHOTOS_PER_MARKER = 8;

/**
 * Where the camera looks. The title pose fits a ground span (`fitM`) to the screen, which
 * only the renderer can size, so the zoom it uses is
 *   fitM === undefined ? zoom : lerp(zoom ?? fitZ, fitZ, fitShare ?? 1), with fitZ = fitZoom(fitM, lat, heightPx)
 * (see camera.ts). Blends between the title and the climb move `fitShare` from 1 to 0.
 * `globeZoom` is set only in the opening: the zoom the reel starts from (INTRO_ZOOM).
 * `padTop` is a share of the frame's height; `padLeft` the share of the overlay column's left padding
 * (leftPad, 1 when unset): the fly-by camera's is 0, its head mid-frame as in the fly-by (framePadding).
 */
export type ReelCamera = {
  lng: number; lat: number; pitch: number; bearing: number; padTop: number; padLeft?: number;
  zoom?: number; fitM?: number; globeZoom?: number; fitShare?: number;
};

/** Everything the screen shows at one instant of the reel. */
export type ReelFrame = {
  phase: "opening" | "title" | "descent" | "climb" | "summit" | "outro";
  progress: number; // 0..1 of the route drawn
  head: TrackPoint;
  tod: number; sunAzimuthDeg: number | null; // null when the story, not the real sun, decides
  camera: ReelCamera;
  lamps: { lng: number; lat: number; strength: number }[];
  titleOpacity: number; hudOpacity: number;
  hud: { eleM: number; gainedM: number; walkedM: number; slopeDeg: number; clock: string | null };
  labels: { beatId: string; opacity: number }[];
  caption: { text: string; opacity: number; unverified?: boolean } | null; // unverified: drawn as the safety rail says (protocol 9)
  card: { photos: string[]; index: number; opacity: number; unverified?: boolean } | null; // unverified: a safety-critical marker's photos (protocol 9)
  summit: { pulse: number; lampsArrived: number } | null;
};

export type Timeline = {
  totalS: number;
  beats: (Beat & { t: number })[]; // t: when progress first reaches the beat (a landmark: when it starts to appear)
  phases: { t: number; label: string }[];
  frame(t: number): ReelFrame;
};
