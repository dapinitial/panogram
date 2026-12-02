"use client";

import { create } from "zustand";
import type { AtlasPlot, FlyConfig, MapRoutePoint, Trip, TripMarker } from "@/lib/db";
import { FEATURED, featuredPlot } from "@/lib/featured";
import { hasRealDay } from "@/lib/reel/clock";
import { placePhotos, placementTrack, type GeoPhoto } from "@/lib/reel/photo-place";
import { MAX_PHOTOS_PER_MARKER, type ReelConfig } from "@/lib/reel/types";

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
/** Where a photo is now: on a marker (its place in the marker's list) or in the Unplaced tray. */
export type PhotoFrom = { marker: number; index: number } | { tray: number };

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
  addPhotos(photos: GeoPhoto[], openedAt: number, marker?: number): { placed: number } | null;
  movePhoto(from: PhotoFrom, to: number, at?: number): boolean; removePhoto(from: PhotoFrom): void;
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

// A marker's photos and the Unplaced tray as stored: an empty list is no key at all, like the caption.
const withPhotos = (m: TripMarker, photos: string[]): TripMarker => {
  const next: TripMarker = { ...m, photos };
  if (!photos.length) delete next.photos;
  return next;
};
const trayOf = (d: Draft): string[] => d.fly.reel?.unplacedPhotos ?? [];
const withTray = (d: Draft, tray: string[]): Draft => {
  const reel: ReelConfig = { ...d.fly.reel, unplacedPhotos: tray };
  if (!tray.length) delete reel.unplacedPhotos;
  return { ...d, fly: { ...d.fly, reel } };
};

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

// What opening a different draft resets; `view` is kept so the editor stays where it was.
const FRESH = { dirty: false, error: "", addMode: false, selectedMarker: null, playing: false } as const;
const fresh = (s: StudioState) => ({ ...FRESH, opened: s.opened + 1 });

export const useStudio = create<StudioState>()((set, get) => {
  // Edit the draft (no-op without one) and mark it dirty. Callers pass a new object only
  // for what changed, so `route` keeps its identity unless an action replaces it.
  const edit = (fn: (d: Draft) => Draft) =>
    set((s) => (s.draft ? { draft: fn(s.draft), dirty: true } : {}));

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
      return { ...d, fly: { ...d.fly, reel } };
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

    // Photos finished uploading. `openedAt` is `opened` when they were dropped: if another trip (or none)
    // is open now they belong to the trip they were dropped on, so nothing is written and null comes back.
    // With `marker` they go onto that marker; otherwise placePhotos decides by their positions.
    // Whatever does not fit lands in the Unplaced tray. Uploaded files are never removed (they stay in storage).
    addPhotos: (photos, openedAt, marker) => {
      const s = get(), d = s.draft;
      if (!d || s.opened !== openedAt || !photos.length) return null;
      let placed: { markers: TripMarker[]; unplaced: string[] };
      const target = marker === undefined ? undefined : d.markers[marker];
      if (target) {
        const room = Math.max(0, MAX_PHOTOS_PER_MARKER - (target.photos?.length ?? 0)), urls = photos.map((p) => p.url);
        placed = { markers: d.markers.map((m) => (m === target ? withPhotos(m, [...(m.photos ?? []), ...urls.slice(0, room)]) : m)), unplaced: urls.slice(room) };
      } else {
        const tr = placementTrack(d.route);
        placed = tr ? placePhotos(tr, d.markers, photos) : { markers: d.markers, unplaced: photos.map((p) => p.url) };
      }
      edit((d) => (placed.unplaced.length ? withTray({ ...d, markers: placed.markers }, [...trayOf(d), ...placed.unplaced]) : { ...d, markers: placed.markers }));
      return { placed: photos.length - placed.unplaced.length };
    },
    // Onto marker `to` at position `at` (default: last): a reorder when it is already on that marker.
    // A full marker refuses a photo from elsewhere (false), so nothing is lost.
    movePhoto: (from, to, at) => {
      const d = get().draft, target = d?.markers[to];
      if (!d || !target) return false;
      const fromTray = "tray" in from;
      const url = fromTray ? trayOf(d)[from.tray] : d.markers[from.marker]?.photos?.[from.index];
      if (url === undefined) return false;
      if ((fromTray || from.marker !== to) && (target.photos?.length ?? 0) >= MAX_PHOTOS_PER_MARKER) return false;
      edit((d) => {
        const markers = d.markers.map((m, i) => {
          const leaves = !fromTray && i === from.marker;
          if (i !== to && !leaves) return m;
          const photos = (m.photos ?? []).filter((_, j) => !leaves || j !== from.index);
          if (i === to) photos.splice(Math.min(at ?? photos.length, photos.length), 0, url);
          return withPhotos(m, photos);
        });
        return fromTray ? withTray({ ...d, markers }, trayOf(d).filter((_, j) => j !== from.tray)) : { ...d, markers };
      });
      return true;
    },
    // Drops the reference only: the file stays in storage (never overwrite or delete a stored file).
    removePhoto: (from) => edit((d) => ("tray" in from
      ? withTray(d, trayOf(d).filter((_, j) => j !== from.tray))
      : { ...d, markers: d.markers.map((m, i) => (i === from.marker ? withPhotos(m, (m.photos ?? []).filter((_, j) => j !== from.index)) : m)) })),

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
    markSaved: (saved, savedFrom, openedAt) => set((s) => {
      const trips = [saved, ...s.trips.filter((t) => t.id !== saved.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (!s.draft || s.opened !== openedAt) return { trips, busy: false };
      return {
        trips, busy: false,
        draft: { ...s.draft, id: saved.id, slug: saved.slug, published: saved.published },
        dirty: s.draft === savedFrom ? false : s.dirty,
      };
    }),
    // After a delete: the list drops the trip and, if it was the open one, the editor closes clean.
    dropTrip: (id) => set((s) => ({
      trips: s.trips.filter((t) => t.id !== id),
      ...(s.draft?.id === id ? { draft: null, dirty: false } : {}),
    })),
    setTeam: (editors, invites) => set({ editors, invites }),
  };
});
