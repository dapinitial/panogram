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

/** What a save changes on a live embed: the film it plays, or the reel's camera (types.ts, `camera`). */
export type EmbedChange = EmbedView | "camera";

/** The warnings, one sentence per change: each direction the embed can switch, and a new camera. */
export const EMBED_CHANGE_TEXT: Record<EmbedChange, string> = {
  reel: "Pages that embed this trip will switch to the reel when you save.",
  flyby: "Pages that embed this trip will switch back to the fly-by when you save.",
  camera: "Pages that embed this trip will show the new camera when you save.",
};

type SavedTrip = { route: MapRoutePoint[][]; fly: { reel?: ReelConfig }; published: boolean };

/**
 * What saving the draft would change on a live trip's embed, or null when nothing would.
 * It compares the film the embed plays (no ?view: only a page that asks for one carries it) for
 * the saved trip and for the draft, so any edit that flips it counts: the Reel style switch, a
 * story or real day cleared or chosen, a new route. When both play the reel, a change of camera
 * ("Close" or "Fly-by") counts too: the client's page moves differently. Only for a trip live
 * before and after the save.
 */
export function embedChange(saved: SavedTrip | undefined, draft: SavedTrip): EmbedChange | null {
  if (!saved?.published || !draft.published) return null;
  const before = embedView(saved, undefined), after = embedView(draft, undefined);
  if (before !== after) return after;
  return after === "reel" && saved.fly.reel?.camera !== draft.fly.reel?.camera ? "camera" : null;
}
