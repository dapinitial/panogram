// "Reel style" in the Studio, as pure rules: which film the stage shows, and what the switch writes.
// The Studio's Fly-by view shows what the trip's embed plays: with Reel style on, the reel's film
// filling the stage (the shape the embed's iframe has) in place of the globe.
import type { MapRoutePoint } from "@/lib/db";
import { routeBlocker } from "@/lib/reel/ready";
import { REEL_DEFAULTS, type ReelConfig } from "@/lib/reel/types";
import type { StudioView } from "./useStudio";

/** What fills the stage: the fly-by's globe, the tall 9:16 reel (Reel view), or the reel filling the free space (Fly-by view). */
export type Stage = "globe" | "reel-tall" | "reel-wide";

type Trip = { route: MapRoutePoint[][]; fly: { reel?: ReelConfig } };

/**
 * Which film the stage shows. Fly-by view shows the reel when Reel style is on and the route can be
 * filmed; without a story the reel's own prompt asks for one over it. While markers are being placed
 * on the map (`addMode`), the globe, since that is where they go.
 */
export function stageFor(view: StudioView, draft: Trip | null, addMode: boolean): Stage {
  if (view === "reel") return "reel-tall";
  const reel = draft?.fly.reel;
  if (!draft || reel?.defaultView !== "reel" || addMode) return "globe";
  return routeBlocker(draft.route, reel.span ?? REEL_DEFAULTS.span) === null ? "reel-wide" : "globe";
}

/**
 * What flipping the switch writes into `fly.reel`. On also chooses the fly-by's camera: "still the
 * fly-by, with the reel's look" (the Camera pills beside it can say Close). Off removes only the
 * switch; the camera stays as it is.
 */
export function reelStylePatch(on: boolean): Partial<ReelConfig> {
  return on ? { defaultView: "reel", camera: "flyby" } : { defaultView: undefined };
}

/** Why the switch cannot be turned on (a route the reel cannot film), or null. A missing story does not block it. */
export function styleSwitchBlocker(route: MapRoutePoint[][], reel: ReelConfig | undefined): string | null {
  return routeBlocker(route, reel?.span ?? REEL_DEFAULTS.span);
}
