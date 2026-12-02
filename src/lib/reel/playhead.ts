// The reel's clock, kept outside React: the player and the Studio timeline read and move it
// by subscription, so nothing re-renders sixty times a second.

export type Playhead = { now(): number; seek(t: number): void; subscribe(fn: (t: number) => void): () => void };

export function createPlayhead(): Playhead {
  let t = 0;
  const listeners = new Set<(t: number) => void>();
  return {
    now: () => t,
    seek(next) {
      // A seek to the instant already shown changes nothing, so nobody repaints for it.
      if (next === t) return;
      t = next;
      for (const fn of [...listeners]) fn(t);
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
  };
}
