// The inspector as a bottom sheet on a phone (globals.css, "phone" blocks): two heights and a handle.
// Pure, so the gestures are tested in node; useSheet.ts wires them to the page.

export type SheetSize = "half" | "tall";

/** A drag on the handle shorter than this, either way, changes nothing. */
export const SHEET_DRAG_PX = 32;

/** Where the panel is a sheet (the phone blocks in globals.css; keep the two in step). Wider, it is the side panel. */
export const SHEET_MEDIA = "(max-width: 560px), (max-width: 899px) and (max-height: 500px)";

/** What a tap on the handle (Enter or Space too), or a drag of `dy` px down (negative: up), does to the sheet. */
export function sheetAfter(size: SheetSize, gesture: "tap" | number): SheetSize | "closed" {
  if (gesture === "tap") return size === "half" ? "tall" : "half";
  if (gesture <= -SHEET_DRAG_PX) return "tall";
  if (gesture >= SHEET_DRAG_PX) return size === "tall" ? "half" : "closed";
  return size;
}

/** A pointer click this soon after a drag on the handle ended is that drag's own click, not a tap. */
export const DRAG_CLICK_MS = 400;
/** Whether a click on the handle only ends a drag (so must not toggle). `detail` 0 is a keyboard click, never swallowed. */
export const clickEndsDrag = (detail: number, sinceDragMs: number): boolean => detail > 0 && sinceDragMs < DRAG_CLICK_MS;
