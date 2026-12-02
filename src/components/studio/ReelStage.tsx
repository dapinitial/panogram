"use client";

import TripReel, { type TripReelProps } from "@/components/reel/TripReel";
import type { MapRoutePoint } from "@/lib/db";
import type { Playhead } from "@/lib/reel/playhead";
import type { ReelConfig } from "@/lib/reel/types";
import StoryPrompt from "./StoryPrompt";
import { needsStory, type Draft } from "./useStudio";

// The Reel view's stage: the 9:16 film centred over the dimmed fly-by map. It plays the
// draft, not the saved trip, so every edit shows at once. Time belongs to the Studio: the
// shell's one playhead and its `playing` flag drive the reel; the timeline moves them.

// One empty config for every trip without reel settings: a fresh `{}` per render would
// rebuild the reel's timeline (and call onReady) on every render.
const NO_SETTINGS: ReelConfig = {};

/** Why a route cannot be filmed, in the editor's words. Mirrors the cases where buildTrack returns null. */
export function whyNoReel(route: MapRoutePoint[][]): string {
  const pts = route.flat();
  if (pts.length < 2) return "This route has only one point, so there is nothing to film.";
  if (!pts.some((p) => p.ele !== null)) {
    return "This route has no elevation, so there is no climb to film. Upload a GPX recorded with altitude to make a reel.";
  }
  return "This route never climbs above where it starts, so there is no climb to film.";
}

type Props = {
  draft: Draft; usable: boolean; playhead: Playhead; playing: boolean;
  onReady: NonNullable<TripReelProps["onReady"]>; onEnded: () => void; onStoryChosen: () => void;
};

export default function ReelStage({ draft, usable, playhead, playing, onReady, onEnded, onStoryChosen }: Props) {
  return (
    <div className="st-reel-stage">
      <div className="st-reel-frame">
        {usable ? (<>
          {/* `route` is the draft's own array: a copy would rebuild the whole map. */}
          <TripReel route={draft.route} markers={draft.markers} title={draft.title || "Untitled trip"} region={draft.region}
            color={draft.color} config={draft.fly.reel ?? NO_SETTINGS} mode="studio" playhead={playhead} playing={playing}
            showPlaceholderCards onReady={onReady} onEnded={onEnded} />
          {needsStory(draft) && <StoryPrompt onChosen={onStoryChosen} />}
        </>) : (
          <p className="st-reel-why" role="status">{whyNoReel(draft.route)}</p>
        )}
      </div>
    </div>
  );
}
