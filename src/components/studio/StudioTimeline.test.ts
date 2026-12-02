import { describe, expect, it } from "vitest";
import { captionSide, captionWords, type ReelInfo } from "./StudioTimeline";

type B = ReelInfo["beats"][number];
const cap = (id: string, t: number, text: string, unverified = false): B => ({ id, kind: "caption", p: 0, t, text, auto: false, ...(unverified ? { unverified } : {}) });

describe("captionWords", () => {
  it("shows two close unverified notes as one pair with one mark", () => {
    const w = captionWords([cap("a", 30, "Two bolts", true), cap("b", 31, "Old sling", true)], 60);
    expect(w).toEqual([{ id: "a", t: 30, text: "Two bolts / Old sling", unverified: true }]);
  });
  it("keeps unverified notes far apart separate, and drops plain captions that would crowd them", () => {
    const w = captionWords([cap("a", 10, "A", true), cap("x", 12, "Lunch"), cap("b", 40, "B", true), cap("y", 25, "Tea")], 60);
    expect(w.map((x) => x.text)).toEqual(["A", "Tea", "B"]);
  });
});

describe("captionSide", () => {
  it("anchors words near either end of the lane on that end, so the unverified mark never runs off it", () => {
    expect(captionSide(2, 60)).toBe("start");
    expect(captionSide(57, 60)).toBe("end");
  });
  it("centres words anywhere else on their tick", () => {
    expect(captionSide(30, 60)).toBeUndefined();
    expect(captionSide(12, 60)).toBeUndefined();
  });
});
