"use client";

import type { Draft } from "./useStudio";

// Fly-by view's bottom bar when the globe is on the stage: Fly the trail (Stop while it flies) and the route's figures.

const km = (m: number) => (m / 1000).toFixed(1);

export default function FlybyBar({ draft, routed, playing, onPlay, onStop }: { draft: Draft; routed: boolean; playing: boolean; onPlay: () => void; onStop: () => void }) {
  return (
    <footer className="st-bottom st-glass">
      {playing
        ? <button type="button" className="st-play" onClick={onStop}>■ Stop</button>
        : <button type="button" className="st-play is-go" disabled={!routed} onClick={onPlay}>▶ Fly the trail</button>}
      {routed && (
        <span className="st-figures">
          {km(draft.distanceM)}{" "}km · +{Math.round(draft.gainM)}{" "}m{draft.summitM != null ? ` · ${draft.summitM.toLocaleString()} m` : ""}
        </span>
      )}
    </footer>
  );
}
