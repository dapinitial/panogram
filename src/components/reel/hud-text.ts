// The HUD's own text, as tight boxes in the page's px: what no reel label's words may lie on while the HUD
// shows (ReelPins.ts passes them to placePin as `words`). They stop words only, never a dot: the HUD
// carries no safety mark, so a critical pin's ring under it stays (protocol 9).

/** The place and clock line, the big elevation, the gained and walked line, the slope read-out. */
const HUD_TEXT = ".reel-hud > .reel-kicker, .reel-hud .reel-ele, .reel-hud .reel-sub, .reel-hud .reel-slope";
/** Half the height of the band kept round the profile's line, in px (the line is 1 to 2 px; a label across it reads as struck through). */
const BAND = 4;
const STEPS = 16;

/** One Range read per text element, and the profile's line as a chain of thin bands round its points (not its mostly empty box). */
export function hudTextRects(reel: Element): DOMRect[] {
  const out: DOMRect[] = [], text = document.createRange();
  for (const el of reel.querySelectorAll(HUD_TEXT)) {
    text.selectNodeContents(el);
    for (const r of text.getClientRects()) if (r.width > 0 && r.height > 0) out.push(r);
  }
  const line = reel.querySelector<SVGPathElement>(".reel-hud .reel-profile-base"), m = line?.getScreenCTM();
  if (!line || !m) return out;
  const len = line.getTotalLength();
  const at = (i: number) => line.getPointAtLength((len * i) / STEPS).matrixTransform(m);
  for (let i = 0, a = at(0); i < STEPS; i++) {
    const b = at(i + 1), top = Math.min(a.y, b.y) - BAND, left = Math.min(a.x, b.x);
    out.push(new DOMRect(left, top, Math.max(1, Math.abs(b.x - a.x)), Math.abs(b.y - a.y) + 2 * BAND));
    a = b;
  }
  return out;
}
