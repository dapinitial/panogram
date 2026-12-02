import type { MapRoutePoint } from "@/lib/db";
import { hasRealDay } from "./clock";
import { buildTrack } from "./track";
import { REEL_DEFAULTS, type ReelConfig } from "./types";

/**
 * Whether a saved trip can play as a reel with no editor present (the public reel page).
 * It needs a route that climbs, and a story or a real day chosen in the Studio: the same
 * two things the Studio asks for before it plays. A trip nobody set up as a reel has none.
 */
export function reelReady(route: MapRoutePoint[][], config: ReelConfig | undefined): boolean {
  if (!config || (!config.story && !hasRealDay(config))) return false;
  if (!route.some((seg) => seg.length > 1)) return false;
  return buildTrack(route, config.span ?? REEL_DEFAULTS.span) !== null;
}
