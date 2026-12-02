// Where a reel label goes, so it is honest and whole: a label whose place (its dot) is out of
// the shot is not drawn, and a safety-critical label's "unverified" mark always lies wholly in
// the frame and clear of the HUD and the logo. No label's words are drawn over a showing caption or the HUD's text.
// The name gives way (ellipsis), the mark never does. Words with no whole place hide, but a dot in
// the shot stays (protocol 9: a critical pin keeps its dashed ring), unless it is on a showing caption's text.
// On the left of its dot the text reads mark, then name, so if anything is ever cut it is the name.

export type PinSide = "left" | "right";
export type Rect = { left: number; top: number; right: number; bottom: number };

/** Room kept between a label and the frame's edge, and between the dot and its text, in px. */
export const PIN_EDGE_PAD = 6;
export const PIN_GAP = 6;
/** A dot this close to (or past) the frame's edge counts as out of the shot. */
export const PIN_DOT_MARGIN = 8;
/** A label only changes side for this much more shown text, so it does not jump to and fro. */
export const PIN_HYSTERESIS = 20;

export type PinInput = {
  x: number; y: number; frameW: number; frameH: number;
  /** The text's natural width (name and mark), the mark's width (0 for none) and its line height. */
  textW: number; markW: number; lineH: number; dotW: number;
  prefer: PinSide; current?: PinSide;
  /** Areas the mark must not sit under (the logo, the HUD), in frame px. */
  avoid?: Rect[];
  /** Areas the label's words may not cover: a caption's text while it shows, so nothing is drawn over its mark. A dot under one is hidden too. */
  clear?: Rect[];
  /** Areas that stop the label's words only: the HUD's text while it shows. A dot under one stays (it carries no mark to keep clear). */
  words?: Rect[];
};
/** Hidden words: `dot` says whether the dot still shows (its point in the shot and not under anything). */
export type PinPlace = { visible: false; dot: boolean } | {
  visible: true; side: PinSide; maxW: number; textLeft: number; textRight: number; markLeft: number; markRight: number;
};

const other = (s: PinSide): PinSide => (s === "right" ? "left" : "right");
const hits = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export function placePin(o: PinInput): PinPlace {
  const m = PIN_DOT_MARGIN;
  if (!(o.x >= m && o.x <= o.frameW - m && o.y >= m && o.y <= o.frameH - m)) return { visible: false, dot: false };
  const r = o.dotW / 2, dotBox = { left: o.x - r, right: o.x + r, top: o.y - r, bottom: o.y + r };
  if ((o.clear ?? []).some((a) => hits(dotBox, a))) return { visible: false, dot: false };

  const reach = o.dotW / 2 + PIN_GAP;
  const room: Record<PinSide, number> = {
    right: Math.max(0, o.frameW - PIN_EDGE_PAD - (o.x + reach)),
    left: Math.max(0, o.x - reach - PIN_EDGE_PAD),
  };
  // What a side would draw: the text cut to its room, but never narrower than the mark.
  const span = (side: PinSide) => {
    const w = Math.max(Math.min(o.textW, room[side]), o.markW);
    const textLeft = side === "right" ? o.x + reach : o.x - reach - w;
    const textRight = textLeft + w;
    const markLeft = side === "right" ? textRight - o.markW : textLeft;
    return { side, maxW: room[side], textLeft, textRight, markLeft, markRight: markLeft + o.markW };
  };
  // A side is usable when the whole mark fits there and is clear of everything to avoid, and the
  // label's line (dot to end of text) is clear of everything to keep clear.
  const usable = (side: PinSide) => {
    const s = span(side), half = o.lineH / 2, top = o.y - half, bottom = o.y + half;
    const label = side === "right" ? { left: o.x - o.dotW / 2, right: s.textRight, top, bottom } : { left: s.textLeft, right: o.x + o.dotW / 2, top, bottom };
    if ((o.clear ?? []).some((r) => hits(label, r)) || (o.words ?? []).some((r) => hits(label, r))) return false;
    if (o.markW <= 0) return true;
    if (room[side] < o.markW) return false;
    const mark = { left: s.markLeft, right: s.markRight, top, bottom };
    return !(o.avoid ?? []).some((r) => hits(mark, r));
  };
  const shown = (side: PinSide) => Math.min(o.textW, room[side]);

  // Whole on the usual side, else whole on the other, else on the roomier side, shortened.
  const ranked: PinSide[] = shown(o.prefer) >= o.textW ? [o.prefer, other(o.prefer)]
    : shown(other(o.prefer)) >= o.textW || shown(other(o.prefer)) > shown(o.prefer) ? [other(o.prefer), o.prefer]
    : [o.prefer, other(o.prefer)];
  let side = ranked.find(usable);
  if (!side) return { visible: false, dot: true };
  // Hysteresis: stay on the current side while it is usable, unless the move shows clearly more.
  if (o.current && side !== o.current && usable(o.current) && shown(side) <= shown(o.current) + PIN_HYSTERESIS) side = o.current;
  return { visible: true, ...span(side) };
}
