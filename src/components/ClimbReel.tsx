"use client";

import dynamic from "next/dynamic";

// SPIKE — THROWAWAY (see ClimbReelImpl). Mapbox is browser-only, so it loads
// client-side only, like every other map surface here.
const Impl = dynamic(() => import("./ClimbReelImpl"), {
  ssr: false,
  loading: () => <div className="climb-stage"><p className="climb-note">Lifting the mountain…</p></div>,
});

export default function ClimbReel(props: { shell?: boolean; brand?: string }) {
  return <Impl {...props} />;
}
