// "Here": the one meaning of the word wherever the Studio adds a photo at the film's playhead (the
// empty photo card, the timeline's "+ Photo"). It is the place on the filmed route the head is at
// that second. Before the climb starts (the opening, the title, the drop to the trailhead) that is
// the start of the filmed span; at the summit and in the ending, its top. Pure: no map, DOM or store.
import type { MapRoutePoint } from "../db";
import { nearestOnAny, placementTracks, type GeoPhoto } from "./photo-place";
import { pointAt } from "./track";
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
 * "Here" as a photo is placed: the head at second `t`, moved to the nearest point on a real segment of
 * the route. The film flies straight across a gap between two recorded segments (a drive, a lift), but
 * placement measures each segment on its own (placementTracks), so a head over the gap could be far
 * from both and its photo would go to Unplaced. Snapped, a photo placed here always lands on the route.
 * With no segment to snap to it is the head as it is.
 */
export function hereOnRoute(tl: Pick<Timeline, "frame" | "phases">, t: number, route: MapRoutePoint[][]): Place {
  const head = hereAt(tl, t), near = nearestOnAny(placementTracks(route), head.lat, head.lng);
  if (!near) return head;
  const p = pointAt(near.track, near.p * near.track.totalM);
  return { lat: p.lat, lng: p.lng };
}

/**
 * Photos added here carry the place itself as their position, whatever their own GPS says: the editor
 * chose the moment. Handed to the usual placement (placePhotos) they join a marker within its join
 * distance, or make one automatic photo marker exactly there; what a marker cannot hold waits in Unplaced.
 */
export const photosAt = (urls: string[], at: Place): GeoPhoto[] => urls.map((url) => ({ url, lat: at.lat, lng: at.lng }));
