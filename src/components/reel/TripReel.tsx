"use client";

// The reel player: a short vertical map film of a trip, drawn frame by frame from the pure
// timeline in src/lib/reel/. Mapbox touches window and WebGL, so it loads client-only.
import dynamic from "next/dynamic";
import type { MapRoutePoint, TripMarker } from "@/lib/db";
import type { Playhead } from "@/lib/reel/playhead";
import type { ReelConfig, Timeline } from "@/lib/reel/types";

export type TripReelProps = {
  route: MapRoutePoint[][]; markers: TripMarker[]; title: string; region: string; color: string;
  config: ReelConfig; mode: "studio" | "embed" | "export";
  flyPitch?: number;                                // the trip's fly-by angle (fly.pitch), used by the fly-by camera only
  playhead?: Playhead; playing?: boolean;          // studio mode: the Studio owns time
  autoplay?: boolean;                               // embed mode: false waits on the title frame for a tap (default true)
  showPlaceholderCards?: boolean;                   // studio only: "Your photo here" at p 0.3 and 0.62 when no marker has photos
  onAddPhoto?: () => void;                          // studio only: the empty card is a button that adds a photo at its moment
  onLinkOpen?: () => void;                          // studio: a photo's "See more ↗" was opened, so pause (the embed pauses itself)
  onReady?: (info: { totalS: number; beats: Timeline["beats"]; phases: Timeline["phases"]; frame: Timeline["frame"] }) => void;
  onEnded?: () => void;
};

const Impl = dynamic(() => import("./TripReelImpl"), {
  ssr: false,
  loading: () => <div className="reel"><p className="reel-note">Lifting the mountain…</p></div>,
});

export default function TripReel(props: TripReelProps) {
  return <Impl {...props} />;
}
