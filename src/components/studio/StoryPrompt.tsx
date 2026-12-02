"use client";

import { useEffect } from "react";
import type { ReelStory } from "@/lib/reel/types";
import { storyLookText } from "./reel-style";
import { useStudio } from "./useStudio";
import { closeSheet, isSheet } from "./useSheet";

// Covers the reel until the editor says what kind of day it was: the reel invents no
// night and no sunrise, so without a story (or a real date and times) it has to ask.
// While it covers the reel, the reel does not play underneath it. On a phone it wins over an open
// sheet: the sheet closes when the prompt appears (opening Look from here afterwards is the editor's choice).
// The date and time fields live in Reel view's Look, so from the Fly-by view the link goes there (`onLook`).
// Adding a story here: a new ReelStory in src/lib/reel/types.ts, its sky in sky.ts, a button below.

const STORIES: { id: ReelStory; label: string; note: string }[] = [
  { id: "alpine-start", label: "Alpine start", note: "Night start, headlamps, sunrise on top" },
  { id: "day", label: "Day", note: "Daylight throughout" },
];

export default function StoryPrompt({ onChosen, onLook }: { onChosen: () => void; onLook: () => void }) {
  const { patchReel, setPlaying } = useStudio.getState();
  const playing = useStudio((s) => s.playing), view = useStudio((s) => s.view);
  useEffect(() => { if (playing) setPlaying(false); }, [playing, setPlaying]);
  useEffect(() => { if (isSheet()) closeSheet(); }, []);
  const pick = (story: ReelStory) => { patchReel({ story }); onChosen(); };

  return (
    <div className="st-story" role="dialog" aria-labelledby="st-story-q">
      <h2 id="st-story-q">What kind of day is this?</h2>
      {STORIES.map((s) => (
        <button key={s.id} type="button" className="st-story-pick" onClick={() => pick(s.id)}>
          <b>{s.label}</b><span>{s.note}</span>
        </button>
      ))}
      <button type="button" className="st-story-alt" onClick={onLook}>{storyLookText(view)}</button>
    </div>
  );
}
