import type { MapRoutePoint } from "@/lib/db";
import { hasRealDay } from "./clock";
import { buildTrack } from "./track";
import { REEL_DEFAULTS, type ReelConfig } from "./types";

// Whether a saved trip can play as a reel with no editor present, and if not, why, in the
// editor's words. The one source of these sentences: the Studio's Reel view and Share section show them.

export const STORY_FIRST = "Choose a story in Reel view first.";

/** Why a route cannot be filmed (the cases where buildTrack gives no track), or null when it can. */
export function routeBlocker(route: MapRoutePoint[][], span: NonNullable<ReelConfig["span"]>): string | null {
  if (route.some((seg) => seg.length > 1) && buildTrack(route, span) !== null) return null;
  const pts = route.flat();
  if (pts.length < 2) return "This route has only one point, so there is nothing to film.";
  if (!pts.some((p) => p.ele !== null)) {
    return "This route has no elevation, so there is no climb to film. Upload a GPX recorded with altitude to make a reel.";
  }
  return "This route never climbs above where it starts, so there is no climb to film.";
}

/**
 * What stops the trip playing as a reel, or null when nothing does. It needs a route that climbs
 * (named first) and a story or a real day chosen in the Studio: the same two things the Studio
 * asks for before it plays. A trip nobody set up as a reel has neither of the second.
 */
export function reelBlocker(route: MapRoutePoint[][], config: ReelConfig | undefined): string | null {
  const why = routeBlocker(route, config?.span ?? REEL_DEFAULTS.span);
  if (why) return why;
  return !config || (!config.story && !hasRealDay(config)) ? STORY_FIRST : null;
}

/** Whether a saved trip can play as a reel with no editor present (the public reel pages). */
export function reelReady(route: MapRoutePoint[][], config: ReelConfig | undefined): boolean {
  return reelBlocker(route, config) === null;
}
