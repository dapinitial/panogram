// The only file that talks to storage for trips: a marker photo, resized in the browser when it is
// added (resizeTripPhoto) and uploaded as the signed-in editor when the trip is saved
// (uploadTripPhoto). Browser-only (canvas + the cookie session).
//
// Storage rules for this plan: every upload gets a fresh random name (upsert off), so nothing
// stored is ever overwritten, and nothing here deletes: removing a photo in the Studio only
// drops its URL from the trip. The uploaded copy is a canvas re-encode, so it carries no EXIF
// (no GPS): the position is read from the ORIGINAL file before the resize (lib/exif.ts).
import { downscaleTo } from "./downscale";
import { PHOTO_TYPES, UNREADABLE } from "./photo-types";
import { browserSupabase } from "./supabase-browser";

/** The long edge of an uploaded trip photo, in pixels: sharp on a phone, light to download. */
export const PHOTO_MAX_EDGE = 1600;
const PHOTO_QUALITY = 0.85;
const BUCKET = "panoramas";

export type UploadResult = { url: string } | { error: string };
/** What the Studio's Save calls to store one resized photo; the dev page passes a stand-in with the same shape. */
export type UploadPhoto = (tripId: string, resized: File) => Promise<UploadResult>;

export { PHOTO_TYPES, UNREADABLE } from "./photo-types";
export const CANNOT_RESIZE = "This browser cannot resize photos.";

/**
 * The copy that is uploaded: JPEG, at most PHOTO_MAX_EDGE on its long edge, no EXIF; or why there is none.
 * Any other type (GIF, BMP, AVIF, HEIC, ...) is refused by its declared type, before it is decoded.
 */
export async function resizeTripPhoto(file: File): Promise<{ file: File } | { error: string }> {
  if (!PHOTO_TYPES.includes(file.type)) return { error: UNREADABLE };
  const r = await downscaleTo(file, PHOTO_MAX_EDGE, PHOTO_QUALITY);
  return "file" in r ? r : { error: r.error === "unsupported" ? CANNOT_RESIZE : UNREADABLE };
}

/**
 * Store one photo already resized by resizeTripPhoto (the Studio keeps only that copy, never the
 * original with its EXIF), under the trip, as the signed-in editor. Its public URL, or why not.
 */
export async function uploadTripPhoto(tripId: string, resized: File): Promise<UploadResult> {
  const sb = browserSupabase();
  if (!sb) return { error: "Photos need the database, which is not set up here." };
  // No session (never signed in, or it expired): stop before storage is asked anything.
  const { data } = await sb.auth.getSession();
  if (!data.session) return { error: "Sign in to add photos." };
  // A trip id is a uuid; anything else must not shape a storage path.
  if (!/^[0-9a-f-]{36}$/i.test(tripId)) return { error: "Save the trip once, then add photos." };
  // Only the resized copy is a JPEG this code made; anything else is not uploaded.
  if (resized.type !== "image/jpeg") return { error: UNREADABLE };
  const path = `trips/${tripId}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, resized, { contentType: "image/jpeg", upsert: false });
  if (error) return { error: "The upload was refused. Check you are signed in as an editor." };
  return { url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
}
