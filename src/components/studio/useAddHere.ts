"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { hereOnRoute, type Place } from "@/lib/reel/here";
import { PHOTO_TYPES } from "@/lib/photo-types";
import type { Playhead } from "@/lib/reel/playhead";
import { MAX_PHOTOS_PER_MARKER } from "@/lib/reel/types";
import { track } from "@/lib/telemetry";
import { addPhotoFiles } from "./photo-add";
import type { PhotoFrom } from "./photo-edit";
import { usePhotoJobs } from "./photo-jobs";
import { photoOnMap, placePhotoAt } from "./photo-place-at";
import { SEEK_INTO_S, type ReelInfo } from "./StudioTimeline";
import { useStudio, type StudioView } from "./useStudio";

// Adding and placing photos where the film is: "here" is the place on the filmed route at the playhead
// (lib/reel/here.ts), the one meaning everywhere. The empty card and "+ Photo" add new photos here (a
// file picker); "Place here" and a drag onto the film move a photo already in the trip here, a drag onto
// the timeline to the time under the pointer; "Place on the map" waits for the next map click (the
// add-marker mode). After each, the film shows that moment with the photo's card. Offered only while a
// reel with its timeline is on the stage (`canPlace`); over the plain globe there is no playhead.

export type Here = {
  canPlace: boolean;
  /** New photos at the playhead: the card's own moment (`"card"`) or the playhead's (`"button"`). */
  addHere(source: "card" | "button"): void;
  /** A photo in the trip to the playhead's place, or to second `t`'s. */
  placeHere(from: PhotoFrom, t?: number, how?: "here" | "timeline" | "film"): void;
  /** "Place on the map": the next map click places this tray photo. */
  placeOnMap(url: string): void;
  /** The map was clicked in add mode: true when it placed a photo (so no plain marker is added). */
  mapClick(at: Place): boolean;
  totalS: number;
};

export const HereContext = createContext<Here | null>(null);
export const useHere = () => useContext(HereContext);

const FULL = `That marker already has ${MAX_PHOTOS_PER_MARKER} photos, the most one can hold.`;
const OFF_ROUTE = "That place is not on the route, so the photo is in Unplaced.";

export function useAddHere(playhead: Playhead, info: ReelInfo | null, onView: (v: StudioView) => void): Here {
  // The photo whose moment to show once the reel reports its new timeline (it is rebuilt by the add):
  // tried at once and again on each report, since the add and the report can come in either order.
  const show = useRef<{ url: string; opened: number } | null>(null), infoRef = useRef(info);
  const picker = useRef<HTMLInputElement | null>(null);
  const placing = usePhotoJobs((s) => s.placing), addMode = useStudio((s) => s.addMode);

  const tryShow = useCallback(() => {
    const w = show.current, tl = infoRef.current;
    if (!w || !tl) return;
    if (useStudio.getState().opened !== w.opened) { show.current = null; return; }
    const b = tl.beats.find((x) => x.kind === "photo" && x.photos?.includes(w.url));
    if (!b) return; // not this timeline yet: the next report has it
    playhead.seek(Math.min(tl.totalS, b.t + SEEK_INTO_S));
    show.current = null;
  }, [playhead]);
  useEffect(() => { infoRef.current = info; tryShow(); }, [info, tryShow]);

  // "Place on the map" ends with the add mode (its cancel), with Escape, or on another trip.
  useEffect(() => { if (placing && !addMode) usePhotoJobs.setState({ placing: null }); }, [placing, addMode]);
  useEffect(() => {
    if (!placing) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { usePhotoJobs.setState({ placing: null }); useStudio.setState({ addMode: false }); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [placing]);
  useEffect(() => () => { picker.current?.remove(); }, []);

  const pause = () => { if (useStudio.getState().playing) useStudio.getState().setPlaying(false); };
  const shown = useCallback((r: { marker: number | null } | null, url: string | undefined, opened: number) => {
    if (r?.marker != null && url) { show.current = { url, opened }; tryShow(); }
  }, [tryShow]);

  return useMemo<Here>(() => ({
    canPlace: !!info,
    totalS: info?.totalS ?? 0,
    addHere(source) {
      const st = useStudio.getState();
      if (!info || !st.draft?.id) return;
      pause();
      let t = playhead.now();
      // The empty card's moment is its own beat's, wherever in its window the playhead is.
      if (source === "card") t = [...info.beats].reverse().find((b) => b.kind === "photo" && b.t <= t + 0.05)?.t ?? t;
      const here = hereOnRoute(info, t, st.draft.route), openedAt = st.opened; // on a real segment, never over a gap
      if (!picker.current) {
        const input = document.createElement("input");
        Object.assign(input, { type: "file", multiple: true, accept: PHOTO_TYPES.join(","), hidden: true });
        document.body.append(input);
        picker.current = input;
      }
      const input = picker.current;
      input.onchange = () => {
        const files = [...(input.files ?? [])];
        input.value = "";
        if (!files.length || useStudio.getState().opened !== openedAt) return;
        void addPhotoFiles(files, { here }, "here").then((r) => {
          const d = useStudio.getState().draft;
          shown(r, r?.marker != null ? d?.markers[r.marker]?.photos?.at(-1) : undefined, openedAt);
        });
      };
      input.click();
    },
    placeHere(from, t, how = "here") {
      const st = useStudio.getState();
      if (!info || !st.draft) return;
      pause();
      const at = hereOnRoute(info, t ?? playhead.now(), st.draft.route);
      const url = "tray" in from ? st.draft.fly.reel?.unplacedPhotos?.[from.tray] : st.draft.markers[from.marker]?.photos?.[from.index];
      const r = st.editPhotos((d) => placePhotoAt(d, from, at));
      if (!r) return;
      if (r.why) st.setError(r.why === "full" ? FULL : OFF_ROUTE); // the placement's own reason, never guessed
      track("trip_photo_place", { props: { how } });
      shown(r, url, st.opened);
    },
    placeOnMap(url) {
      const st = useStudio.getState();
      pause();
      if (st.view === "reel") onView("flyby"); // markers are placed on the Fly-by map
      usePhotoJobs.setState({ placing: { url, opened: st.opened } });
      useStudio.setState({ addMode: true });
    },
    mapClick(at) {
      const p = usePhotoJobs.getState().placing, st = useStudio.getState();
      if (!p) return false;
      usePhotoJobs.setState({ placing: null });
      if (p.opened !== st.opened) return false;
      const r = st.editPhotos((d) => photoOnMap(d, p.url, at));
      useStudio.setState({ addMode: false });
      if (r?.marker != null) { st.selectMarker(r.marker); track("trip_photo_place", { props: { how: "map" } }); }
      return !!r;
    },
  }), [info, playhead, onView, shown]);
}
