"use client";

import StudioShell from "@/components/studio/StudioShell";
import { UploadPhotoContext } from "@/components/studio/upload-context";
import { uploadTripPhoto, type UploadPhoto } from "@/lib/trip-media";

// The Trips CMS editor. The Studio itself lives in src/components/studio/ (a full-bleed
// map with floating panels over one store); this name stays so /studio needs no change.
// `uploadPhoto` stores a kept photo when the trip is saved: the real upload unless the dev page passes a stand-in.
export default function TripStudio({ uploadPhoto = uploadTripPhoto, ...props }: { baseUrl: string; userId: string; uploadPhoto?: UploadPhoto }) {
  return (
    <UploadPhotoContext value={uploadPhoto}>
      <StudioShell {...props} />
    </UploadPhotoContext>
  );
}
