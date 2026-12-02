import { describe, expect, it } from "vitest";
import { studioMark } from "./brand";

describe("the brand in the Studio's top bar", () => {
  it("shows the logo beside the word Studio when a logo is set, named for a screen reader", () => {
    expect(studioMark({ name: "Acme Guides", logoUrl: "/brand/logo.png" })).toEqual({
      logo: { src: "/brand/logo.png", alt: "Acme Guides" }, word: "Studio",
    });
  });

  it("leaves the logo's alt empty when the deployment has no brand name (the word says enough)", () => {
    expect(studioMark({ name: "", logoUrl: "/brand/logo.png" }).logo).toEqual({ src: "/brand/logo.png", alt: "" });
  });

  it("shows only the word when no logo is set", () => {
    expect(studioMark({ name: "Acme Guides", logoUrl: "" })).toEqual({ logo: null, word: "Studio" });
    expect(studioMark({ name: "", logoUrl: "   " })).toEqual({ logo: null, word: "Studio" });
  });

  it("falls back to the word alone once the logo has failed to load, so no empty box is left", () => {
    expect(studioMark({ name: "Acme Guides", logoUrl: "/missing.png" }, true)).toEqual({ logo: null, word: "Studio" });
  });
});
