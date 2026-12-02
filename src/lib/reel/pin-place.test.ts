import { describe, expect, it } from "vitest";
import { placePin, PIN_EDGE_PAD, PIN_GAP, type PinInput, type PinSide, type Rect } from "./pin-place";

const W = 380, H = 676, DOT = 10, REACH = DOT / 2 + PIN_GAP, MARK = 100;
const base = (o: Partial<PinInput>): PinInput => ({ x: 100, y: 500, frameW: W, frameH: H, textW: 120, markW: 0, lineH: 14, dotW: DOT, prefer: "right", ...o });
const on = (o: Partial<PinInput>) => { const r = placePin(base(o)); if (!r.visible) throw new Error("hidden"); return r; };

describe("placePin", () => {
  it("keeps the usual side when the text fits there", () => {
    expect(on({ x: 100 })).toMatchObject({ side: "right", maxW: W - PIN_EDGE_PAD - 100 - REACH, textLeft: 100 + REACH });
    expect(on({ x: 300, prefer: "left" }).side).toBe("left");
  });
  it("moves a label that would cross the right edge to the left of its dot", () => {
    const r = on({ x: 330, textW: 180 });
    expect(r.side).toBe("left");
    expect(r.maxW).toBe(330 - REACH - PIN_EDGE_PAD);
  });
  it("moves a label that would cross the left edge to the right of its dot", () => expect(on({ x: 30, textW: 150, prefer: "left" }).side).toBe("right"));
  it("shortens a label too long for either side, on the roomier side", () => {
    expect(on({ x: 150, textW: 900 })).toMatchObject({ side: "right", maxW: W - PIN_EDGE_PAD - 150 - REACH });
    expect(on({ x: 260, textW: 900 }).side).toBe("left");
  });

  it("does not draw a label whose dot is out of the shot, on any edge", () => {
    for (const p of [{ x: -20 }, { x: 2 }, { x: W - 2 }, { x: W + 50 }, { y: -5 }, { y: 3 }, { y: H - 3 }, { y: H + 40 }]) {
      expect(placePin(base(p)).visible).toBe(false);
    }
  });

  it("puts the mark first on the left, so the end nearest the dot is the name", () => {
    const r = on({ x: 330, textW: 260, markW: MARK });
    expect(r.side).toBe("left");
    expect(r.markLeft).toBe(r.textLeft);
    expect(r.textRight).toBe(330 - REACH);
  });

  it("keeps a visible unverified mark wholly inside the frame for every dot position", () => {
    for (const textW of [MARK, 160, 230, 420]) {
      for (const dir of [1, -1]) {
        let current: PinSide | undefined;
        for (let i = -200; i <= W + 200; i++) {
          const x = dir > 0 ? i : W - i;
          const r = placePin(base({ x, textW, markW: MARK, current }));
          if (!r.visible) { current = undefined; continue; }
          expect(r.markLeft).toBeGreaterThanOrEqual(0);
          expect(r.markRight).toBeLessThanOrEqual(W);
          expect(r.markRight - r.markLeft).toBe(MARK);
          current = r.side;
        }
      }
    }
  });

  it("keeps the mark clear of the logo and the HUD, hiding the label if it cannot be", () => {
    const logo: Rect = { left: 290, top: 20, right: 362, bottom: 60 };
    const hud: Rect = { left: 23, top: 57, right: 357, bottom: 230 };
    for (let y = 0; y <= H; y += 2) {
      for (let x = 0; x <= W; x += 2) {
        const r = placePin(base({ x, y, textW: 230, markW: MARK, avoid: [logo, hud] }));
        if (!r.visible) continue;
        const mark = { left: r.markLeft, right: r.markRight, top: y - 7, bottom: y + 7 };
        for (const a of [logo, hud]) expect(mark.left < a.right && a.left < mark.right && mark.top < a.bottom && a.top < mark.bottom).toBe(false);
      }
    }
    // A dot just below the logo on the right: the mark moves to the side that is clear.
    expect(on({ x: 300, y: 66, textW: 230, markW: MARK, avoid: [logo] }).side).toBe("left");
  });

  it("hides an unverified label when the mark fits on neither side", () => {
    expect(placePin(base({ x: 100, frameW: 200, textW: 160, markW: 120 })).visible).toBe(false);
  });

  it("does not change sides for a dot moving a pixel either way around a threshold", () => {
    // Around the centre, where a long label fits on neither side, and around where it stops fitting on the right.
    for (const [x0, textW] of [[W / 2, 400], [W - PIN_EDGE_PAD - REACH - 150, 150]] as const) {
      const start = on({ x: x0, textW, markW: MARK }).side;
      let current: PinSide = start;
      for (const dx of [1, -1, 1, -1, 2, -2, 1]) {
        current = on({ x: x0 + dx, textW, markW: MARK, current }).side;
        expect(current).toBe(start);
      }
    }
  });
});

// A wide frame (the embed at 1280 × 720): the HUD is in the left column, 405 px wide (a 9:16
// frame of the height), and the logo at the top of the right column. The safety rail holds the same.
describe("placePin in a wide frame", () => {
  const WW = 1280, WH = 720, COL = 405;
  const hud: Rect = { left: 0.06 * COL, top: 0.085 * WH, right: 0.94 * COL, bottom: 0.085 * WH + 190 };
  const logo: Rect = { left: WW - 0.05 * COL - 0.19 * COL, top: 0.03 * WH, right: WW - 0.05 * COL, bottom: 0.03 * WH + 45 };
  const wide = (o: Partial<PinInput>): PinInput => base({ frameW: WW, frameH: WH, textW: 230, markW: MARK, avoid: [hud, logo], ...o });

  it("keeps a visible unverified mark whole, in the frame and clear of the HUD and the logo, everywhere", () => {
    for (const prefer of ["right", "left"] as const) {
      for (let y = 0; y <= WH; y += 6) {
        let current: PinSide | undefined;
        for (let x = -40; x <= WW + 40; x += 4) {
          const r = placePin(wide({ x, y, prefer, current }));
          if (!r.visible) { current = undefined; continue; }
          expect(r.markLeft).toBeGreaterThanOrEqual(0);
          expect(r.markRight).toBeLessThanOrEqual(WW);
          expect(r.markRight - r.markLeft).toBe(MARK);
          const mark = { left: r.markLeft, right: r.markRight, top: y - 7, bottom: y + 7 };
          for (const a of [hud, logo]) expect(mark.left < a.right && a.left < mark.right && mark.top < a.bottom && a.top < mark.bottom).toBe(false);
          current = r.side;
        }
      }
    }
  });

  it("moves a label beside the HUD into the open part of the frame", () => {
    expect(on(wide({ x: COL + 20, y: 150, prefer: "left" })).side).toBe("right");
  });

  it("shows a label in the open part whole, where a tall frame would have cut it", () => {
    const r = on(wide({ x: 700, y: 400, textW: 420 }));
    expect(r.maxW).toBeGreaterThanOrEqual(420);
  });

  it("hides a label whose mark would sit on the HUD on either side", () => {
    expect(placePin(wide({ x: COL / 2, y: 150 })).visible).toBe(false);
  });

});

// Protocol 9: a pin whose point is in the shot keeps its dot (a critical one its dashed ring); only its
// words hide when they have no whole, uncovered place. The dot hides only out of the shot or on a showing
// caption's text. Otherwise as before: an ordinary pin's words may lie in the HUD's empty parts, by the
// logo and the corners (the player gives it no `avoid`); a critical pin's mark needs a whole, clear place.
describe("placePin: words hide, the dot stays", () => {
  const caption: Rect = { left: 23, top: 290, right: 357, bottom: 312 };
  const hud: Rect = { left: 23, top: 57, right: 357, bottom: 230 };
  const kinds = [{ name: "an ordinary pin", markW: 0 }, { name: "a critical pin", markW: MARK }];
  for (const k of kinds) {
    describe(k.name, () => {
      it("keeps the dot, words hidden, when its label line lies on a showing caption on both sides, and shows the words once the caption goes", () => {
        // The dot sits just below the caption: its own place is clear, the label line is not.
        const o = { x: 150, y: 318, markW: k.markW, textW: 230, lineH: 14, clear: [caption] };
        expect(placePin(base(o))).toEqual({ visible: false, dot: true });
        expect(placePin(base({ ...o, clear: [] })).visible).toBe(true);
      });
      it("hides the dot too when the dot itself is on the caption's text", () => {
        expect(placePin(base({ x: 150, y: 300, markW: k.markW, clear: [caption] }))).toEqual({ visible: false, dot: false });
      });
      it("shows a dot beside a short caption: inside the caption block's width, outside its text", () => {
        const short: Rect = { left: 23, top: 290, right: 120, bottom: 312 }; // "High point": the text's own box
        expect(placePin(base({ x: 250, y: 300, textW: 80, markW: k.markW, clear: [short] })).visible).toBe(true);
      });
      it("hides everything when its point is out of the shot", () => {
        for (const p of [{ x: -20 }, { x: W + 5 }, { y: -5 }, { y: H + 40 }]) expect(placePin(base({ ...p, markW: k.markW }))).toEqual({ visible: false, dot: false });
      });
      it("moves the words to the side of the dot that is clear of the caption", () => {
        const right: Rect = { left: 160, top: 290, right: 357, bottom: 312 };
        expect(on({ x: 150, y: 318, textW: 120, markW: k.markW, clear: [right] }).side).toBe("left");
      });
    });
  }
  it("keeps a critical pin's dot, words hidden, when the mark has no whole place", () => {
    expect(placePin(base({ x: 100, frameW: 200, textW: 160, markW: 120 }))).toEqual({ visible: false, dot: true });
  });
  it("keeps a critical pin's dot, words hidden, when its point is inside the HUD's box (the ring is drawn above the HUD)", () => {
    expect(placePin(base({ x: 150, y: 150, textW: 230, markW: MARK, avoid: [hud] }))).toEqual({ visible: false, dot: true });
  });
  it("shows an ordinary pin whose point and words lie inside the HUD's box, words and dot, as before", () => {
    expect(on({ x: 60, y: 150, textW: 120 })).toMatchObject({ side: "right" });
    expect(on({ x: 60, y: 150, textW: 120, avoid: [hud] })).toMatchObject({ side: "right" }); // even if it were given the HUD
  });
  it("shows an ordinary pin by the logo, words and dot, as before", () => {
    const logo: Rect = { left: 290, top: 20, right: 362, bottom: 60 };
    expect(on({ x: 300, y: 40, textW: 40, avoid: [logo] }).visible).toBe(true); // its dot and words on the logo's box
  });
  it("keeps a critical pin's dot, words hidden, when its mark would sit on the HUD on either side", () => {
    // Dot just under the HUD: the line box overlaps the HUD's bottom edge, the dot's own place does not.
    expect(placePin(base({ x: 150, y: 236, textW: 230, markW: MARK, lineH: 14, avoid: [hud] }))).toEqual({ visible: false, dot: true });
  });
  it("leaves a label well away from the caption as it was", () => {
    expect(on({ x: 150, y: 500, clear: [caption] })).toEqual(on({ x: 150, y: 500 }));
  });
});


// The HUD's own text (place and clock, elevation, gained and walked, profile, slope) stops a label's words, never its
// dot: it carries no safety mark, so a critical pin's ring under it stays (protocol 9). Only a showing caption's
// text (`clear`) hides a dot. `words` are those HUD rectangles.
describe("placePin: the HUD's text stops words, not dots", () => {
  const caption: Rect = { left: 23, top: 290, right: 357, bottom: 312 };
  const ele: Rect = { left: 24, top: 70, right: 203, bottom: 142 }; // the big elevation's line box, as at 405 x 720
  const sub: Rect = { left: 24, top: 137, right: 330, bottom: 153 };
  const hits = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const lineOf = (x: number, y: number, r: Extract<ReturnType<typeof placePin>, { visible: true }>): Rect =>
    r.side === "right" ? { left: x - DOT / 2, right: r.textRight, top: y - 7, bottom: y + 7 } : { left: r.textLeft, right: x + DOT / 2, top: y - 7, bottom: y + 7 };

  it("keeps a critical dot on HUD text, its words hidden when no side is free", () => {
    expect(placePin(base({ x: 150, y: 100, markW: MARK, textW: 230, words: [ele] }))).toEqual({ visible: false, dot: true });
  });
  it("keeps a critical dot on HUD text, its words moved to a free side", () => {
    const r = on({ x: 210, y: 100, markW: MARK, textW: 150, words: [ele] });
    expect(r.side).toBe("right");
    expect(hits(lineOf(210, 100, r), ele)).toBe(false);
  });
  it("keeps an ordinary dot on HUD text", () => {
    expect(placePin(base({ x: 150, y: 145, textW: 120, words: [ele, sub] }))).toEqual({ visible: false, dot: true });
  });
  it("still hides a dot on the caption's text", () => {
    expect(placePin(base({ x: 150, y: 300, markW: MARK, clear: [caption], words: [ele] }))).toEqual({ visible: false, dot: false });
  });
  it("never lets words overlap either kind of rectangle, wherever the dot is", () => {
    for (let x = 10; x <= W - 10; x += 7) for (let y = 40; y <= 340; y += 5) for (const markW of [0, MARK]) {
      const r = placePin(base({ x, y, markW, textW: 140, clear: [caption], words: [ele, sub] }));
      if (!r.visible) continue;
      const line = lineOf(x, y, r);
      for (const box of [caption, ele, sub]) expect(hits(line, box)).toBe(false);
    }
  });
});
