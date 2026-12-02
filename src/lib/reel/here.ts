// "Here": the one meaning of the word wherever the Studio adds a photo at the film's playhead (the
// empty photo card, the timeline's "+ Photo"). It is the place on the filmed route the head is at
// that second. Before the climb starts (the opening, the title, the drop to the trailhead) that is
// the start of the filmed span; at the summit and in the ending, its top. Pure: no map, DOM or store.
import type { GeoPhoto } from "./photo-place";
import type { Timeline } from "./types";

export type Place = { lat: number; lng: number };

/** The route position at second `t` of the reel (any number, as `frame` takes). */
export function hereAt(tl: Pick<Timeline, "frame" | "phases">, t: number): Place {
  const f = tl.frame(t);
  // The opening and the title show the whole route, so their head is the top: "here" is where the climb begins.
  const before = f.phase === "opening" || f.phase === "title";
  const climb = tl.phases.find((p) => p.label === "Climb")?.t ?? 0;
  const head = before ? tl.frame(climb).head : f.head;
  return { lat: head.lat, lng: head.lng };
}

/**
 * Photos added here carry the place itself as their position, whatever their own GPS says: the editor
 * chose the moment. Handed to the usual placement (placePhotos) they join a marker within its join
 * distance, or make one automatic photo marker exactly there; what a marker cannot hold waits in Unplaced.
 */
export const photosAt = (urls: string[], at: Place): GeoPhoto[] => urls.map((url) => ({ url, lat: at.lat, lng: at.lng }));
