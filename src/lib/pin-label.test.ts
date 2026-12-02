import { describe, expect, it } from "vitest";
import { pinLabelParts } from "./pin-label";

describe("pinLabelParts", () => {
  it("marks a safety-critical pin unverified, in its own line and in its tooltip", () =>
    expect(pinLabelParts("Rappel bolts", true)).toEqual({ name: "Rappel bolts", mark: "unverified", title: "Rappel bolts · unverified" }));
  it("leaves any other pin as its name", () =>
    expect(pinLabelParts("Camp", false)).toEqual({ name: "Camp", mark: null, title: "Camp" }));
});
