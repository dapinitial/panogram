// The photo types a trip takes, and the sentence that says so: one source for the resize
// (trip-media.ts), the Studio's file picker and a drop anywhere on the Studio (route-drop.ts).
// Pure, so it can be read in node without the browser's storage client.

/** The only photo types a trip takes. The picker's `accept` limits the dialog, not a drop, so each drop checks too. */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const UNREADABLE = "Only JPEG, PNG or WebP photos can be added.";
