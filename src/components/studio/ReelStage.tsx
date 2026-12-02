"use client";

import TripReel, { type TripReelProps } from "@/components/reel/TripReel";
import type { Playhead } from "@/lib/reel/playhead";
import { routeBlocker } from "@/lib/reel/ready";
import { REEL_DEFAULTS, type ReelConfig } from "@/lib/reel/types";
import { droppedPhoto, isPhotoDrag } from "./MarkerPhotos";
import StoryPrompt from "./StoryPrompt";
import { useHere } from "./useAddHere";
import { needsStory, useStudio, type Draft } from "./useStudio";

// The Reel view's stage: the 9:16 film centred over the dimmed fly-by map. It plays the
// draft, not the saved trip, so every edit shows at once. Time belongs to the Studio: the
// shell's one playhead and its `playing` flag drive the reel; the timeline moves them.
// Photos (useAddHere.ts): the empty card adds new ones at its moment; a photo dragged from the
// Markers panel onto the frame lands at the playhead; a photo's link opened pauses the film.

// One empty config for every trip without reel settings: a fresh `{}` per render would
// rebuild the reel's timeline (and call onReady) on every render.
const NO_SETTINGS: ReelConfig = {};

type Props = {
  draft: Draft; usable: boolean; playhead: Playhead; playing: boolean;
  onReady: NonNullable<TripReelProps["onReady"]>; onEnded: () => void; onStoryChosen: () => void;
  /** The story prompt's "enter the date and times": Reel view's Look, where those fields are. */
  onStoryLook: () => void;
};

const pause = () => useStudio.getState().setPlaying(false);

export default function ReelStage({ draft, usable, playhead, playing, onReady, onEnded, onStoryChosen, onStoryLook }: Props) {
  const here = useHere(), place = here?.canPlace ? here : null;
  const addCard = () => here?.addHere("card");
  return (
    <div className="st-reel-stage">
      <div className="st-reel-frame"
        onDragOver={place ? (e) => { if (isPhotoDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } } : undefined}
        onDrop={place ? (e) => { const from = droppedPhoto(e); if (!from) return; e.preventDefault(); place.placeHere(from, undefined, "film"); } : undefined}>
        {usable ? (<>
          {/* `route` is the draft's own array: a copy would rebuild the whole map. */}
          <TripReel route={draft.route} markers={draft.markers} title={draft.title || "Untitled trip"} region={draft.region}
            color={draft.color} config={draft.fly.reel ?? NO_SETTINGS} flyPitch={draft.fly.pitch} mode="studio" playhead={playhead} playing={playing}
            showPlaceholderCards onReady={onReady} onEnded={onEnded} onAddPhoto={place && draft.id ? addCard : undefined} onLinkOpen={pause} />
          {needsStory(draft) && <StoryPrompt onChosen={onStoryChosen} onLook={onStoryLook} />}
        </>) : (
          <p className="st-reel-why" role="status">{routeBlocker(draft.route, draft.fly.reel?.span ?? REEL_DEFAULTS.span)}</p>
        )}
      </div>
      {/* On a phone too short for a whole 180 x 320 frame, the frame's place says why (globals.css): one or the other. */}
      <p className="st-reel-turn">Turn the phone upright to see the reel.</p>
      <p className="st-reel-turn st-reel-short">This screen is too short to show the reel.</p>
    </div>
  );
}
