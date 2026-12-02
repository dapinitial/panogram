import { describe, expect, it } from "vitest";
import { COLUMN_MIN_PX, columnWidth, framePadding, leftPad, mixPose } from "./camera";
import type { ReelCamera } from "./types";

// The wide frame: the overlay's left column (title, HUD, caption) is as wide as a 9:16 frame of
// the frame's height (at least COLUMN_MIN_PX, never wider than the frame), so the camera moves
// the head right, into the open part of the frame.
describe("columnWidth", () => {
  it("is the whole frame at 9:16 and narrower, whatever its size", () => {
    expect(columnWidth(405, 720)).toBe(405);
    expect(columnWidth(390, 844)).toBe(390);
    expect(columnWidth(300, 533)).toBe(300);
    expect(columnWidth(200, 600)).toBe(200);
  });
  it("is a 9:16 frame of the height in a wider frame", () => {
    expect(columnWidth(1280, 720)).toBe(405);
    expect(columnWidth(1920, 1080)).toBe(607.5);
  });
  it("is never narrower than the floor in a wide frame, so type stays readable at the snippet's 540 px", () => {
    expect(COLUMN_MIN_PX).toBe(380);
    expect(columnWidth(1100, 540)).toBe(380);
    expect(columnWidth(1600, 600)).toBe(380);
  });
  it("is bounded by the frame when the floor is wider than it", () => {
    expect(columnWidth(300, 200)).toBe(300);
    expect(columnWidth(379, 300)).toBe(379);
  });
  it("is zero for a frame with no size yet", () => {
    expect(columnWidth(0, 0)).toBe(0);
    expect(columnWidth(800, 0)).toBe(0);
  });
});

describe("leftPad", () => {
  it("adds nothing at 9:16 and narrower", () => {
    expect(leftPad(405, 720)).toBe(0);
    expect(leftPad(390, 844)).toBe(0);
    expect(leftPad(300, 900)).toBe(0);
    expect(leftPad(300, 533)).toBe(0);
  });

  it("adds nothing for under 2 px, so whole-pixel rounding of a 9:16 frame does not shift it", () => {
    expect(leftPad(406, 720)).toBe(0); // the column is 405
    expect(leftPad(406.9, 720)).toBe(0);
    expect(leftPad(407, 720)).toBe(2);
    expect(leftPad(381, 500)).toBe(0); // the column is the 380 floor
  });

  it("grows with the width, to at most the column's width", () => {
    let prev = 0;
    for (let w = 405; w <= 3000; w += 25) {
      const pad = leftPad(w, 720);
      expect(pad).toBeGreaterThanOrEqual(prev);
      expect(pad).toBeLessThanOrEqual(columnWidth(w, 720));
      prev = pad;
    }
    expect(leftPad(1280, 720)).toBe(405);
    expect(leftPad(1100, 540)).toBe(380);
    expect(leftPad(1600, 600)).toBe(380);
  });

  it("puts the head (the centre of the padded view) in the open part once the frame is twice the column", () => {
    for (const [w, h] of [[1280, 720], [1100, 540], [1600, 600]]) {
      const head = (w + leftPad(w, h)) / 2;
      expect(head).toBeGreaterThan(columnWidth(w, h));
      expect(head).toBeCloseTo((w + columnWidth(w, h)) / 2); // the middle of what the column leaves
    }
  });

  it("never pushes the head off the frame, keeping half a column to its right", () => {
    for (let w = 100; w <= 3000; w += 7) {
      for (const h of [200, 300, 540, 720, 1080]) {
        const head = (w + leftPad(w, h)) / 2;
        expect(w - head).toBeGreaterThanOrEqual(Math.min(w, columnWidth(w, h)) / 2 - 1e-9);
      }
    }
  });

  it("is zero for a frame with no size yet", () => {
    expect(leftPad(0, 0)).toBe(0);
    expect(leftPad(800, 0)).toBe(0);
  });
});

// The map's padding for a pose: padTop is a share of the height; the overlay column's left padding applies
// in full unless the pose says otherwise (the fly-by camera keeps the head mid-frame, as the fly-by does).
describe("framePadding", () => {
  const close: ReelCamera = { lng: -97, lat: 19, bearing: 0, pitch: 76, zoom: 14, padTop: 0.56 };
  it("pads the top by its share and the left by the overlay's column, as the reel's own camera always has", () => {
    expect(framePadding(close, 1100, 540)).toEqual({ top: 0.56 * 540, bottom: 0, left: 380, right: 0 });
    expect(framePadding(close, 405, 720)).toEqual({ top: 0.56 * 720, bottom: 0, left: 0, right: 0 });
  });
  it("takes only its share of the column's padding when the pose gives one", () => {
    expect(framePadding({ ...close, padTop: 0, padLeft: 0 }, 1100, 540)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
    expect(framePadding({ ...close, padLeft: 0.5 }, 1280, 720).left).toBeCloseTo(202.5, 9);
  });
});

describe("mixPose and padLeft", () => {
  const a: ReelCamera = { lng: -97, lat: 19, bearing: 0, pitch: 70, zoom: 14, padTop: 0.5 };
  it("leaves padLeft out when neither pose has one (the reel's own camera is unchanged)", () => {
    expect("padLeft" in mixPose(a, { ...a, pitch: 60 }, 0.5)).toBe(false);
  });
  it("blends it from the full column (a pose without one) to the pose's share, so a hand-over never jumps", () => {
    const b = { ...a, padLeft: 0 };
    expect(mixPose(a, b, 0).padLeft).toBe(1);
    expect(mixPose(a, b, 0.25).padLeft).toBeCloseTo(0.75, 12);
    expect(mixPose(b, a, 1).padLeft).toBe(1);
  });
});
