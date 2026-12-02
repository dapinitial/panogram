// What fits on the Reel timeline's short lane (a phone): words show whole, or cut with enough left to
// read, or not at all. Never a sliver, and never one label half over another. Pure, so it is tested;
// useLaneFit measures the drawn widths and marks the elements, and globals.css hides what does not fit.

/** How far the last phase name may run past the lane's end (into the bar's own padding), in px. */
const PHASE_SLACK = 12;
/** Which phase names fit whole before the next phase starts, given their drawn widths and the lane's, in px. */
export function phaseFits(widths: number[], ts: number[], totalS: number, laneW: number): boolean[] {
  return ts.map((t, i) => {
    const room = ((i + 1 < ts.length ? ts[i + 1] : totalS) - t) / totalS * laneW + (i + 1 < ts.length ? 0 : PHASE_SLACK);
    return widths[i] <= room;
  });
}

/** A cut caption name must keep at least this many characters (plus its ellipsis), or it is not shown. */
export const NAME_MIN_CHARS = 4;
/**
 * Whether a caption's name, cut to `shownW` px of its `fullW`, is worth showing: whole, or with at least
 * NAME_MIN_CHARS characters and its ellipsis. `fourW` is the drawn width of those characters and the
 * ellipsis when measured; without it, an average character's width is assumed. A shorter name shows only
 * whole. When it is not shown, an unverified caption shows its mark alone and an ordinary one nothing.
 */
export function nameShows(shownW: number, fullW: number, chars: number, fourW?: number): boolean {
  if (shownW >= fullW - 0.5) return true;
  if (chars < NAME_MIN_CHARS) return false;
  return shownW >= (fourW ?? (fullW / chars) * (NAME_MIN_CHARS + 1)) - 0.5;
}

export type CapSpan = { left: number; right: number; unverified: boolean };
/** Which caption words to hide: an ordinary one that any unverified caption would overprint. The unverified ones always show. */
export function capsHidden(spans: CapSpan[]): boolean[] {
  return spans.map((s) => !s.unverified && spans.some((u) => u.unverified && s.left < u.right && u.left < s.right));
}
