"use client";

import StudioShell from "@/components/studio/StudioShell";

// The Trips CMS editor. The Studio itself lives in src/components/studio/ (a full-bleed
// map with floating panels over one store); this name stays so /studio needs no change.
export default function TripStudio(props: { baseUrl: string; userId: string }) {
  return <StudioShell {...props} />;
}
