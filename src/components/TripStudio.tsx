"use client";

import StudioShell from "@/components/studio/StudioShell";
import { UploadPhotoContext } from "@/components/studio/PhotoDrop";
import { uploadTripPhoto, type UploadPhoto } from "@/lib/trip-media";

// The Trips CMS editor. The Studio itself lives in src/components/studio/ (a full-bleed
// map with floating panels over one store); this name stays so /studio needs no change.
// `uploadPhoto` stores a marker photo: the real upload unless the dev page passes a local stand-in.
export default function TripStudio({ uploadPhoto = uploadTripPhoto, ...props }: { baseUrl: string; userId: string; uploadPhoto?: UploadPhoto }) {
  return (
    <UploadPhotoContext value={uploadPhoto}>
      <StudioShell {...props} />
    </UploadPhotoContext>
  );
}
