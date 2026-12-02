// Which side of its dot a reel label sits on, and how wide its text may be, so a label near
// the frame's edge is never cut by the frame. The text is the name plus, for anything
// safety-critical, the " · unverified" mark: the name gives way (ellipsis), the mark never does.

export type PinSide = "left" | "right";

/** Room kept between a label and the frame's edge, and between the dot and its text, in px. */
export const PIN_EDGE_PAD = 6;
export const PIN_GAP = 6;

/**
 * x: the dot's centre in the frame (px); frameW: the frame's width; textW: the text's natural
 * width; dotW: the dot's width; prefer: the side this kind of pin normally uses.
 * Returns the side to use and the widest the text may be there (it is cut to this, never wider).
 */
export function placePin(o: { x: number; frameW: number; textW: number; dotW: number; prefer: PinSide }): { side: PinSide; maxW: number } {
  const reach = o.dotW / 2 + PIN_GAP;
  const room: Record<PinSide, number> = {
    right: Math.max(0, o.frameW - PIN_EDGE_PAD - (o.x + reach)),
    left: Math.max(0, o.x - reach - PIN_EDGE_PAD),
  };
  const other: PinSide = o.prefer === "right" ? "left" : "right";
  // Whole on the usual side, else whole on the other, else on the roomier side, shortened.
  const side = o.textW <= room[o.prefer] ? o.prefer
    : o.textW <= room[other] ? other
    : room[o.prefer] >= room[other] ? o.prefer : other;
  return { side, maxW: room[side] };
}
