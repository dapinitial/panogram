import { describe, expect, it } from "vitest";
import { createPlayhead } from "./playhead";

describe("reel playhead", () => {
  it("tells subscribers when time moves", () => { const p = createPlayhead(); const seen: number[] = []; const off = p.subscribe((t) => seen.push(t)); p.seek(3); p.seek(4.5); off(); p.seek(9); expect(seen).toEqual([3, 4.5]); expect(p.now()).toBe(9); });
  it("ignores a seek to the same instant", () => { const p = createPlayhead(); let n = 0; p.subscribe(() => n++); p.seek(2); p.seek(2); expect(n).toBe(1); });
});
