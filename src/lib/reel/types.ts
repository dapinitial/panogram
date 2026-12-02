import type { IntroLevel } from "../fly-tour";

export type ReelStory = "alpine-start" | "day";

// Per-trip reel settings, stored inside trips.fly.reel (no schema change).
export type ReelConfig = {
  story?: ReelStory; span?: "to-high-point" | "full";
  date?: string; startClock?: string; summitClock?: string; utcOffsetMin?: number;
  weather?: "clear" | "snow" | "rain"; units?: "imperial" | "metric" | "both";
  headlamps?: boolean; autoBeats?: boolean; kicker?: string;
  opening?: IntroLevel; summitMoment?: boolean; confetti?: boolean;
  unplacedPhotos?: string[];
};

export const REEL_DEFAULTS = {
  span: "to-high-point", weather: "clear", units: "both", headlamps: true,
  autoBeats: true, opening: "area", summitMoment: true, confetti: false,
} as const;

export const MAX_PHOTOS_PER_MARKER = 8;
