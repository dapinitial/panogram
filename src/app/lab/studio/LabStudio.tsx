"use client";

import TripStudio from "@/components/TripStudio";
import { resizeTripPhoto, UNREADABLE, type UploadPhoto } from "@/lib/trip-media";

// The dev page's Studio, with photos kept in this tab instead of storage: the same resize as the
// real upload (1600 px, JPEG, no EXIF, unreadable files refused), then a local object URL.
// Nothing is sent anywhere, so the whole drop → place → card flow can be checked without a sign-in.
// The short wait stands in for the network, so progress and a trip switch mid-drop can be seen.
const keepLocally: UploadPhoto = async (_tripId, file) => {
  const small = await resizeTripPhoto(file);
  if (!small) return { error: UNREADABLE };
  await new Promise((r) => setTimeout(r, 700));
  return { url: URL.createObjectURL(small) };
};

export default function LabStudio() {
  return <TripStudio baseUrl="" userId="dev" uploadPhoto={keepLocally} />;
}
