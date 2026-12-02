"use client";

import { useMemo } from "react";
import { EMBED_CHANGE_TEXT, embedChange } from "@/lib/reel/embed-view";
import { useStudio } from "./useStudio";

/**
 * The warning for a live trip whose embed would switch film on save (lib/reel/embed-view.ts,
 * embedChange), or null. Shown in the Share section and, while that is closed, in the Studio's
 * alerts, so a switch caused anywhere (Reel look, a new route) is never silent.
 */
export function useEmbedChange(): string | null {
  const draft = useStudio((s) => s.draft);
  const trips = useStudio((s) => s.trips);
  const saved = draft?.id ? trips.find((t) => t.id === draft.id) : undefined;
  const route = draft?.route, fly = draft?.fly, published = !!draft?.published;
  return useMemo(() => {
    if (!route || !fly) return null;
    const to = embedChange(saved, { route, fly, published });
    return to && EMBED_CHANGE_TEXT[to];
  }, [saved, route, fly, published]);
}
