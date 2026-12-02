// What a file dropped anywhere on the Studio does: a route is imported; otherwise JPEG, PNG and WebP
// photos are added (placed by their own GPS, the rest to Unplaced); other images and videos are refused
// in words that say what is accepted, and anything else as not a route. One thing per drop: a drop
// with a route imports the route and names everything else as left out, photos included.
// Pure, so it is tested without a DOM: only each file's name and type are read here.
import { PHOTO_TYPES, UNREADABLE } from "@/lib/photo-types";

/** The extensions the Route section's file picker accepts (importPlotFile reads them). */
const ROUTE_FILE = /\.(gpx|geojson|json)$/i;
/** Content types a route may carry when its name has no extension (some apps and phones drop it). */
const ROUTE_TYPES = new Set(["application/gpx+xml", "application/geo+json", "application/json"]);
const HAS_EXTENSION = /\.[a-z0-9]{1,8}$/i;
/** A photo the trip takes, by its name, for a file the browser gave no type. */
const PHOTO_FILE = /\.(jpe?g|png|webp)$/i;
/** Images and videos it does not take (yet), by name when there is no type. */
const OTHER_MEDIA = /\.(gif|heic|heif|avif|tiff?|bmp|mp4|mov|m4v|webm|avi|mkv|3gp)$/i;

/** The words the drop shows, in one place. */
export const DROP_TEXT = {
  target: "Drop the route to import it",
  photosTarget: "Drop photos to add them to the trip",
  media: `${UNREADABLE} Videos aren't supported yet.`,
  other: "That file isn't a GPX or GeoJSON route.",
  replace: "Replace route",
  keep: "Keep the current route",
} as const;

type Named = { name: string; type: string };
export type DropPlan<F extends Named> = { route: F; leftOut: number } | { photos: F[]; leftOut: number } | { refuse: string } | null;

/** A photo the trip takes: by its type, or by its name when the browser gave none. */
const isPhoto = (f: Named) => (f.type ? PHOTO_TYPES.includes(f.type) : PHOTO_FILE.test(f.name));
const isOtherMedia = (f: Named) => /^(image|video)\//.test(f.type) || (!f.type && OTHER_MEDIA.test(f.name));

/**
 * The first route file in the drop, and how many other files were left out; else the photos it carries
 * and how many other files were left out; or why nothing is added.
 */
export function planDrop<F extends Named>(files: F[]): DropPlan<F> {
  if (!files.length) return null;
  const isRoute = (f: F) => ROUTE_FILE.test(f.name) || (!HAS_EXTENSION.test(f.name) && ROUTE_TYPES.has(f.type));
  const route = files.find(isRoute);
  if (route) return { route, leftOut: files.length - 1 };
  const photos = files.filter(isPhoto);
  if (photos.length) return { photos, leftOut: files.length - photos.length };
  return { refuse: files.some(isOtherMedia) ? DROP_TEXT.media : DROP_TEXT.other };
}

/** Asked before a drop replaces a route the trip already has: a drop is easy to make by accident. */
export const replaceQuestion = (name: string) => `Replace this trip's route with ${name}?`;

export const leftOutText = (name: string, n: number) =>
  `Only ${name} was used: ${n === 1 ? "the other file was" : `the other ${n} files were`} left out.`;

/** Why files were left out of a drop whose photos were added. */
export const photosLeftOutText = (n: number) => `${n === 1 ? "1 file was" : `${n} files were`} left out. ${DROP_TEXT.media}`;

/** Why photos dropped on the Studio cannot be added yet (the reasons the Studio already gives), or null. */
export function photoDropBlocker(s: { draft: boolean; saved: boolean; routed: boolean }): string | null {
  if (!s.draft) return "Select a trip, or create a new one.";
  if (!s.saved) return "Save the trip once, then add photos.";
  if (!s.routed) return "Upload a route (GPX or GeoJSON) first.";
  return null;
}
