import type { MapRoutePoint } from "@/lib/db";
import { reelReady } from "./ready";
import type { ReelConfig } from "./types";

export type EmbedView = "flyby" | "reel";

/**
 * Which film the trip's one embed URL (/embed/<slug>) plays. `?view=flyby` forces the fly-by;
 * `?view=reel` asks for the reel; with no parameter (or any other value) the Studio's
 * "Reel style" switch decides (`defaultView`). A reel only plays when the saved trip can play
 * one (reelReady); otherwise it is the fly-by, never an error or an empty frame.
 */
export function embedView(trip: { route: MapRoutePoint[][]; fly: { reel?: ReelConfig } }, viewParam: string | undefined): EmbedView {
  if (viewParam === "flyby") return "flyby";
  const wanted = viewParam === "reel" || trip.fly.reel?.defaultView === "reel";
  return wanted && reelReady(trip.route, trip.fly.reel) ? "reel" : "flyby";
}
