// What a file dropped anywhere on the Studio does: a route is imported, photos are pointed to
// the Markers panel (which has its own drop zone, PhotoDrop), anything else is refused.
// Pure, so it is tested without a DOM: only each file's name and type are read here.

/** The extensions the Route section's file picker accepts (importPlotFile reads them). */
const ROUTE_FILE = /\.(gpx|geojson|json)$/i;
const IMAGE_FILE = /\.(jpe?g|png|webp|gif|heic|heif|avif|tiff?)$/i;

/** The words the drop shows, in one place. */
export const DROP_TEXT = {
  target: "Drop the route to import it",
  photos: "Drop photos in the Markers panel.",
  other: "That file isn't a GPX or GeoJSON route.",
  replace: "Replace route",
  keep: "Keep the current route",
} as const;

type Named = { name: string; type: string };
export type DropPlan<F extends Named> = { route: F; leftOut: number } | { refuse: string } | null;

/** The first route file in the drop, and how many other files were left out; or why nothing is imported. */
export function planDrop<F extends Named>(files: F[]): DropPlan<F> {
  if (!files.length) return null;
  const route = files.find((f) => ROUTE_FILE.test(f.name));
  if (route) return { route, leftOut: files.length - 1 };
  const photos = files.some((f) => f.type.startsWith("image/") || IMAGE_FILE.test(f.name));
  return { refuse: photos ? DROP_TEXT.photos : DROP_TEXT.other };
}

/** Asked before a drop replaces a route the trip already has: a drop is easy to make by accident. */
export const replaceQuestion = (name: string) => `Replace this trip's route with ${name}?`;

export const leftOutText = (name: string, n: number) =>
  `Only ${name} was used: ${n === 1 ? "the other file was" : `the other ${n} files were`} left out.`;
