"use client";

import { useEffect } from "react";
import type { ReelStory } from "@/lib/reel/types";
import { useStudio } from "./useStudio";
import { isSheet } from "./useSheet";

// Covers the reel until the editor says what kind of day it was: the reel invents no
// night and no sunrise, so without a story (or a real date and times) it has to ask.
// While it covers the reel, the reel does not play underneath it. On a phone it wins over an open
// sheet: the sheet closes when the prompt appears (opening Look from here afterwards is the editor's choice).
// Adding a story here: a new ReelStory in src/lib/reel/types.ts, its sky in sky.ts, a button below.

const STORIES: { id: ReelStory; label: string; note: string }[] = [
  { id: "alpine-start", label: "Alpine start", note: "Night start, headlamps, sunrise on top" },
  { id: "day", label: "Day", note: "Daylight throughout" },
];

export default function StoryPrompt({ onChosen }: { onChosen: () => void }) {
  const { patchReel, openSection, setPlaying } = useStudio.getState();
  const playing = useStudio((s) => s.playing);
  useEffect(() => { if (playing) setPlaying(false); }, [playing, setPlaying]);
  useEffect(() => { if (isSheet() && useStudio.getState().section) openSection(null); }, [openSection]);
  const pick = (story: ReelStory) => { patchReel({ story }); onChosen(); };

  return (
    <div className="st-story" role="dialog" aria-labelledby="st-story-q">
      <h2 id="st-story-q">What kind of day is this?</h2>
      {STORIES.map((s) => (
        <button key={s.id} type="button" className="st-story-pick" onClick={() => pick(s.id)}>
          <b>{s.label}</b><span>{s.note}</span>
        </button>
      ))}
      <button type="button" className="st-story-alt" onClick={() => openSection("look")}>or enter the date and times in Look</button>
    </div>
  );
}
