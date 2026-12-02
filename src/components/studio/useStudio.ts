"use client";

import { create } from "zustand";
import type { AtlasPlot, FlyConfig, MapRoutePoint, Trip, TripMarker } from "@/lib/db";
import { FEATURED, featuredPlot } from "@/lib/featured";
import { hasRealDay } from "@/lib/reel/clock";
import type { GeoPhoto } from "@/lib/reel/photo-place";
import type { ReelConfig } from "@/lib/reel/types";
import * as photo from "./photo-edit";
import type { PhotoEdit, PhotoFrom, PhotoTo } from "./photo-edit";

export type { PhotoFrom, PhotoTo } from "./photo-edit";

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
export type Editor = { id: string; handle: string; isAdmin: boolean };

export type StudioState = {
  trips: Trip[]; draft: Draft | null; dirty: boolean; busy: boolean; error: string;
  view: StudioView; section: SectionId | null; selectedMarker: number | null; addMode: boolean;
  playing: boolean; pendingNav: (() => void) | null;
  // Bumped whenever a different draft is opened, so panels can drop per-trip ui state (pending confirms).
  opened: number;
  editors: Editor[]; invites: string[];
  setTrips(t: Trip[]): void; patch(p: Partial<Draft>): void; patchFly(p: Partial<FlyConfig>): void; patchReel(p: Partial<ReelConfig>): void;
  patchMarker(i: number, p: Partial<TripMarker>): void; addMarker(m: TripMarker): void; removeMarker(i: number): void;
  applyImport(plot: AtlasPlot): void;
  addPhotos(photos: GeoPhoto[], openedAt: number, to?: PhotoTo): { placed: number; full: number } | null;
  movePhoto(from: PhotoFrom, to: PhotoTo, at?: number): boolean; removePhoto(from: PhotoFrom): void; editPhotos<R extends PhotoEdit>(fn: (d: Draft) => R | null): R | null;
  guarded(fn: () => void): void; confirmNav(): void; cancelNav(): void;
  selectTrip(t: Trip): void; newTrip(): void; loadDemo(): void;
  setView(v: StudioView): void; openSection(s: SectionId | null): void; selectMarker(i: number | null): void;
  setPlaying(b: boolean): void; setError(e: string): void;
  markSaved(saved: Trip, savedFrom: Draft | null, openedAt: number): void; dropTrip(id: string): void;
  setTeam(editors: Editor[], invites: string[]): void;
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

// A route worth flying: at least one segment with two points.
export const hasRoute = (d: Draft | null): boolean => !!d && d.route.some((seg) => seg.length > 1);
export const reelOf = (d: Draft | null): ReelConfig => d?.fly.reel ?? {};
// The reel invents nothing: without a chosen story or a real day (date + times) the editor must ask.
export const needsStory = (d: Draft | null): boolean => !!d && !reelOf(d).story && !hasRealDay(reelOf(d));

const draftOf = (t: Trip): Draft => ({
  id: t.id, slug: t.slug, title: t.title, region: t.region,
  route: t.route, markers: t.markers, color: t.color, summitM: t.summitM,
  distanceM: t.distanceM, gainM: t.gainM, autoplay: t.autoplay, published: t.published, fly: t.fly,
});

/** A marker's caption is one line in the reel: at most this many characters. */
export const CAPTION_MAX = 80;
/** A caption as it is stored: trimmed, cut to CAPTION_MAX, and undefined (no key) rather than "". */
export const storedCaption = (c: string | undefined): string | undefined => c?.trim().slice(0, CAPTION_MAX).trim() || undefined;
const withCaption = (m: TripMarker): TripMarker => {
  if (!("caption" in m)) return m;
  const { caption, ...rest } = m;
  const c = storedCaption(caption);
  return c ? { ...rest, caption: c } : rest;
};

// What opening a different draft (or closing a deleted one) resets; `view` is kept so the editor stays where it was.
const FRESH = { dirty: false, error: "", addMode: false, selectedMarker: null, playing: false, pendingNav: null } as const;
const fresh = (s: StudioState) => ({ ...FRESH, opened: s.opened + 1 });

export const useStudio = create<StudioState>()((set, get) => {
  // Edit the draft (no-op without one) and mark it dirty. Callers pass a new object only
  // for what changed, so `route` keeps its identity unless an action replaces it.
  const edit = (fn: (d: Draft) => Draft) =>
    set((s) => (s.draft ? { draft: fn(s.draft), dirty: true } : {}));
  // A photo edit (photo-edit.ts) may also have removed emptied automatic markers: the selection follows.
  const applyPhotos = (r: PhotoEdit) =>
    set((s) => ({ draft: r.draft, dirty: true, selectedMarker: photo.selectionAfter(s.selectedMarker, r.removed) }));

  return {
    trips: [], draft: null, dirty: false, busy: false, error: "",
    view: "flyby", section: null, selectedMarker: null, addMode: false,
    playing: false, pendingNav: null, opened: 0, editors: [], invites: [],

    setTrips: (trips) => set({ trips }),
    patch: (p) => edit((d) => ({ ...d, ...p })),
    patchFly: (p) => edit((d) => ({ ...d, fly: { ...d.fly, ...p } })),
    patchReel: (p) => edit((d) => {
      const reel: ReelConfig = { ...d.fly.reel, ...p };
      // Undefined means "unset": drop the key so the saved JSON and equality checks stay clean.
      for (const k of Object.keys(reel) as (keyof ReelConfig)[]) if (reel[k] === undefined) delete reel[k];
      // Nothing left (a switch turned on, then off): no reel key either, as an old trip was loaded.
      const fly: FlyConfig = { ...d.fly, reel };
      if (!Object.keys(reel).length) delete fly.reel;
      return { ...d, fly };
    }),

    patchMarker: (i, p) => edit((d) => ({ ...d, markers: d.markers.map((m, j) => (j === i ? withCaption({ ...m, ...p }) : m)) })),
    // The new marker is selected, so its row opens ready to be named.
    addMarker: (m) => {
      const n = get().draft?.markers.length;
      edit((d) => ({ ...d, markers: [...d.markers, withCaption(m)] }));
      set(n === undefined ? { addMode: false } : { addMode: false, selectedMarker: n });
    },
    removeMarker: (i) => {
      const d = get().draft;
      if (!d || i < 0 || i >= d.markers.length) return;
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

    // Photos ready to add (resized and kept). `openedAt` is `opened` when they were dropped: if another trip (or none)
    // is open now they belong to the trip they were dropped on, so nothing is written and null comes back.
    addPhotos: (photos, openedAt, to) => {
      const s = get(), d = s.draft;
      if (!d || s.opened !== openedAt || !photos.length) return null;
      const r = photo.addPhotos(d, photos, to);
      applyPhotos(r);
      return { placed: r.placed, full: r.full };
    },
    // False when it cannot move (a full marker, or no such photo), so the caller can say so.
    movePhoto: (from, to, at) => !!get().editPhotos((d) => photo.movePhoto(d, from, to, at)),
    removePhoto: (from) => { get().editPhotos((d) => photo.removePhoto(d, from)); },
    // Any other photo edit (photo-place-at.ts): applied like the ones above, its result handed back.
    editPhotos: (fn) => { const d = get().draft, r = d && fn(d); if (r) applyPhotos(r); return r ?? null; },

    guarded: (fn) => { if (get().dirty) set({ pendingNav: fn }); else fn(); },
    confirmNav: () => { const go = get().pendingNav; set({ pendingNav: null }); go?.(); },
    cancelNav: () => set({ pendingNav: null }),

    selectTrip: (t) => set((s) => ({ ...fresh(s), draft: draftOf(t) })),
    newTrip: () => set((s) => ({ ...fresh(s), draft: blankDraft() })),
    loadDemo: () => {
      const p = featuredPlot(FEATURED[0]);
      set((s) => ({
        ...fresh(s), dirty: true,
        draft: { ...blankDraft(), title: p.title, region: FEATURED[0].region, route: p.route, color: p.color ?? blankDraft().color,
          distanceM: p.distanceM, gainM: p.gainM, summitM: summitOf(p.route) },
      }));
    },

    setView: (view) => set({ view }),
    openSection: (section) => set({ section }),
    selectMarker: (i) => set(i === null ? { selectedMarker: null } : { selectedMarker: i, section: "markers" }),
    setPlaying: (playing) => set({ playing }),
    setError: (error) => set({ error }),

    // Keeps the live draft (its route array too, so the map does not re-frame) and only adopts what the
    // server assigned. Edits made while the request was in flight make a new draft object, so `dirty`
    // is cleared only when the draft is still the one the save started from.
    // `openedAt` is `opened` when the save started: if another trip (or none) is open now, the server's
    // id/slug/published belong to the trip that was saved, not to this draft, so only the list changes.
    // A publish switch flipped meanwhile is the editor's newer choice; a parked prompt goes once all is saved.
    markSaved: (saved, savedFrom, openedAt) => set((s) => {
      const trips = [saved, ...s.trips.filter((t) => t.id !== saved.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (!s.draft || s.opened !== openedAt) return { trips, busy: false };
      const published = s.draft.published === savedFrom?.published ? saved.published : s.draft.published;
      return { trips, busy: false, draft: { ...s.draft, id: saved.id, slug: saved.slug, published }, ...(s.draft === savedFrom ? { dirty: false, pendingNav: null } : {}) };
    }),
    // After a delete: the list drops the trip and, if it was the open one, the editor closes as on any trip change.
    dropTrip: (id) => set((s) => ({ trips: s.trips.filter((t) => t.id !== id), ...(s.draft?.id === id ? { ...fresh(s), draft: null } : {}) })),
    setTeam: (editors, invites) => set({ editors, invites }),
  };
});
