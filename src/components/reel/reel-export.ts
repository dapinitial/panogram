// The export hook: `window.__reel` lets the capture script draw any instant t and wait until its
// tiles are in and it has painted. Export mode only; split out of TripReelImpl so its loop stays short.
import type { Playhead } from "@/lib/reel/playhead";
import type { Timeline } from "@/lib/reel/types";

type Hooks = {
  loaded: Promise<void>; dead: () => boolean; playhead: () => Playhead; timeline: () => Timeline | null;
  paint: (t: number) => void; settle: (ms: number) => Promise<void>; ready: () => Promise<void> | undefined;
};

/** Installs `window.__reel`; gives back what removes it. */
export function installExport(h: Hooks): () => void {
  const w = window as unknown as { __reel?: unknown };
  w.__reel = {
    get totalS() { return h.timeline()?.totalS ?? 0; },
    frame: async (t: number) => {
      // A map that never loads (bad token, no WebGL) must not hang the capture script. Fonts first: labels are measured in them.
      const ok = await Promise.race([Promise.all([h.loaded, document.fonts.ready]).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 30000))]);
      if (!ok || h.dead()) return false;
      h.playhead().seek(Math.min(Math.max(t, 0), h.timeline()?.totalS ?? 0));
      h.paint(h.playhead().now());
      await Promise.all([h.settle(5000), h.ready()]);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return !h.dead();
    },
  };
  return () => { delete w.__reel; };
}
