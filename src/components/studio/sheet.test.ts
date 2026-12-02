import { describe, expect, it } from "vitest";
import { SHEET_DRAG_PX, sheetAfter } from "./sheet";

describe("sheetAfter", () => {
  it("toggles between the two heights on a tap (or Enter / Space)", () => {
    expect(sheetAfter("half", "tap")).toBe("tall");
    expect(sheetAfter("tall", "tap")).toBe("half");
  });
  it("grows on a drag up and shrinks on a drag down", () => {
    expect(sheetAfter("half", -SHEET_DRAG_PX)).toBe("tall");
    expect(sheetAfter("tall", -200)).toBe("tall");
    expect(sheetAfter("tall", SHEET_DRAG_PX)).toBe("half");
  });
  it("closes on a drag down from the lower height", () => {
    expect(sheetAfter("half", SHEET_DRAG_PX + 40)).toBe("closed");
  });
  it("stays as it is for a drag too short to mean anything", () => {
    expect(sheetAfter("half", SHEET_DRAG_PX - 1)).toBe("half");
    expect(sheetAfter("tall", -(SHEET_DRAG_PX - 1))).toBe("tall");
  });
});
