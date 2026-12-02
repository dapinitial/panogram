"use client";

import { useState, type DragEvent, type RefObject } from "react";
import { droppedPhoto, isPhotoDrag } from "./MarkerPhotos";
import { timeAtPointer } from "./photo-place-at";
import { useHere } from "./useAddHere";
import { useStudio } from "./useStudio";

// The timeline's two ways to put a photo where the film is (useAddHere.ts): "+ Photo" beside the play
// button adds new photos at the playhead; a photo dragged from the Markers panel (a marker's or the
// tray's) onto the bar lands at the time under the pointer, with a line there while it is dragged.

/** "+ Photo": disabled, with the reason as its title, until the film can take one. */
export default function AddPhotoButton({ blocked }: { blocked?: string }) {
  const here = useHere();
  const saved = useStudio((s) => !!s.draft?.id);
  const why = blocked ?? (!here?.canPlace ? "The film is not ready yet" : !saved ? "Save the trip once, then add photos." : undefined);
  return (
    <button type="button" className="st-tl-add" disabled={!!why} title={why ?? "Add photos at the playhead"}
      aria-label="Add a photo here" onClick={() => here?.addHere("button")}>+ Photo</button>
  );
}

/** A photo dropped on the timeline's bar lands at the time under the pointer. `bar` is the slider. */
export function useTimelineDrop(bar: RefObject<HTMLElement | null>) {
  const here = useHere();
  const [x, setX] = useState<number | null>(null);
  const timeAt = (e: DragEvent) => {
    const r = bar.current?.getBoundingClientRect();
    return r ? timeAtPointer(e.clientX, r, here?.totalS ?? 0) : 0;
  };
  const bind = !here?.canPlace ? {} : {
    onDragOver: (e: DragEvent<HTMLDivElement>) => {
      if (!isPhotoDrag(e)) return;
      e.preventDefault(); e.dataTransfer.dropEffect = "move";
      setX(((timeAt(e) / (here.totalS || 1)) * 100));
    },
    onDragLeave: (e: DragEvent<HTMLDivElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setX(null); },
    onDrop: (e: DragEvent<HTMLDivElement>) => {
      setX(null);
      const from = droppedPhoto(e);
      if (!from) return;
      e.preventDefault();
      here.placeHere(from, timeAt(e), "timeline");
    },
  };
  const line = x === null ? null : <div className="st-tl-dropline" style={{ left: `${x}%` }} aria-hidden="true" />;
  return { bind, line };
}
