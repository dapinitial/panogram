"use client";

import { create } from "zustand";
import type { AtlasPlot, FlyConfig, MapRoutePoint, Trip, TripMarker } from "@/lib/db";
import { FEATURED, featuredPlot } from "@/lib/featured";
import { hasRealDay } from "@/lib/reel/clock";
import type { ReelConfig } from "@/lib/reel/types";

// The one place the Studio's state lives: the trip being edited and what is open.
// Pure and synchronous on purpose (no network, no DOM) so it can be tested in node;
// components own the network calls and hand results back (setTrips, markSaved).

export type Draft = {
  id?: string; slug?: string; title: string; region: string;
  route: MapRoutePoint[][]; markers: TripMarker[]; color: string;
  summitM: number | null; distanceM: number; gainM: number;
  autoplay: boolean; published: boolean; fly: FlyConfig;
};
export type SectionId = "trips" | "route" | "look" | "markers" | "share" | "team";
export type StudioView = "flyby" | "reel";

export type StudioState = {
  trips: Trip[]; draft: Draft | null; dirty: boolean; busy: boolean; error: string;
  view: StudioView; section: SectionId | null; selectedMarker: number | null; addMode: boolean;
  playing: boolean; pendingNav: (() => void) | null;
  setTrips(t: Trip[]): void; patch(p: Partial<Draft>): void; patchFly(p: Partial<FlyConfig>): void; patchReel(p: Partial<ReelConfig>): void;
  patchMarker(i: number, p: Partial<TripMarker>): void; addMarker(m: TripMarker): void; removeMarker(i: number): void;
  applyImport(plot: AtlasPlot): void;
  guarded(fn: () => void): void; confirmNav(): void; cancelNav(): void;
  selectTrip(t: Trip): void; newTrip(): void; loadDemo(): void;
  setView(v: StudioView): void; openSection(s: SectionId | null): void; selectMarker(i: number | null): void;
  setPlaying(b: boolean): void; setError(e: string): void; markSaved(saved: Trip): void;
};

export const blankDraft = (): Draft => ({
  title: "", region: "", route: [], markers: [], color: "#57eaff",
  summitM: null, distanceM: 0, gainM: 0, autoplay: true, published: false, fly: {},
});

const summitOf = (route: MapRoutePoint[][]): number | null => {
  let m = -Infinity;
  for (const s of route) for (const p of s) if ((p.ele ?? -Infinity) > m) m = p.ele ?? -Infinity;
  return Number.isFinite(m) ? Math.round(m) : null;
};

export const reelOf = (d: Draft | null): ReelConfig => d?.fly.reel ?? {};
// The reel invents nothing: without a chosen story or a real day (date + times) the editor must ask.
export const needsStory = (d: Draft | null): boolean => !!d && !reelOf(d).story && !hasRealDay(reelOf(d));

const draftOf = (t: Trip): Draft => ({
  id: t.id, slug: t.slug, title: t.title, region: t.region,
  route: t.route, markers: t.markers, color: t.color, summitM: t.summitM,
  distanceM: t.distanceM, gainM: t.gainM, autoplay: t.autoplay, published: t.published, fly: t.fly,
});

// What opening a different draft resets; `view` is kept so the editor stays where it was.
const FRESH = { dirty: false, error: "", addMode: false, selectedMarker: null, playing: false } as const;

export const useStudio = create<StudioState>()((set, get) => {
  // Edit the draft (no-op without one) and mark it dirty. Callers pass a new object only
  // for what changed, so `route` keeps its identity unless an action replaces it.
  const edit = (fn: (d: Draft) => Draft) =>
    set((s) => (s.draft ? { draft: fn(s.draft), dirty: true } : {}));

  return {
    trips: [], draft: null, dirty: false, busy: false, error: "",
    view: "flyby", section: null, selectedMarker: null, addMode: false,
    playing: false, pendingNav: null,

    setTrips: (trips) => set({ trips }),
    patch: (p) => edit((d) => ({ ...d, ...p })),
    patchFly: (p) => edit((d) => ({ ...d, fly: { ...d.fly, ...p } })),
    patchReel: (p) => edit((d) => {
      const reel: ReelConfig = { ...d.fly.reel, ...p };
      // Undefined means "unset": drop the key so the saved JSON and equality checks stay clean.
      for (const k of Object.keys(reel) as (keyof ReelConfig)[]) if (reel[k] === undefined) delete reel[k];
      return { ...d, fly: { ...d.fly, reel } };
    }),

    patchMarker: (i, p) => edit((d) => ({ ...d, markers: d.markers.map((m, j) => (j === i ? { ...m, ...p } : m)) })),
    addMarker: (m) => { edit((d) => ({ ...d, markers: [...d.markers, m] })); set({ addMode: false }); },
    removeMarker: (i) => {
      edit((d) => ({ ...d, markers: d.markers.filter((_, j) => j !== i) }));
      set((s) => {
        const sel = s.selectedMarker;
        if (sel === null || sel < i) return {};
        return { selectedMarker: sel === i ? null : sel - 1 };
      });
    },

    // Replacing the route keeps hand-placed markers; the file's are taken only if there were none.
    applyImport: (plot) => {
      set((s) => {
        const b = s.draft ?? blankDraft();
        return {
          dirty: true,
          draft: {
            ...b, title: b.title || plot.title, route: plot.route,
            markers: b.markers.length ? b.markers : plot.markers,
            color: plot.color ?? b.color, distanceM: plot.distanceM, gainM: plot.gainM, summitM: summitOf(plot.route),
          },
        };
      });
    },

    guarded: (fn) => { if (get().dirty) set({ pendingNav: fn }); else fn(); },
    confirmNav: () => { const go = get().pendingNav; set({ pendingNav: null }); go?.(); },
    cancelNav: () => set({ pendingNav: null }),

    selectTrip: (t) => set({ ...FRESH, draft: draftOf(t) }),
    newTrip: () => set({ ...FRESH, draft: blankDraft() }),
    loadDemo: () => {
      const p = featuredPlot(FEATURED[0]);
      set({
        ...FRESH, dirty: true,
        draft: { ...blankDraft(), title: p.title, region: FEATURED[0].region, route: p.route, color: p.color ?? blankDraft().color,
          distanceM: p.distanceM, gainM: p.gainM, summitM: summitOf(p.route) },
      });
    },

    setView: (view) => set({ view }),
    openSection: (section) => set({ section }),
    selectMarker: (i) => set(i === null ? { selectedMarker: null } : { selectedMarker: i, section: "markers" }),
    setPlaying: (playing) => set({ playing }),
    setError: (error) => set({ error }),

    markSaved: (saved) => set((s) => ({
      draft: draftOf(saved), dirty: false, busy: false,
      trips: [saved, ...s.trips.filter((t) => t.id !== saved.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    })),
  };
});
