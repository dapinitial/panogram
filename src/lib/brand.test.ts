import { describe, expect, it } from "vitest";
import { logoFailedEarly, studioMark } from "./brand";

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

describe("a logo that loaded before the page was listening", () => {
  const broken = { complete: true, naturalWidth: 0, naturalHeight: 0 };
  it("counts a complete raster image with no size as failed", () => {
    expect(logoFailedEarly("/brand/logo.png", broken)).toBe(true);
  });
  it("does not count an image still loading, or one with a size", () => {
    expect(logoFailedEarly("/brand/logo.png", { ...broken, complete: false })).toBe(false);
    expect(logoFailedEarly("/brand/logo.png", { complete: true, naturalWidth: 120, naturalHeight: 30 })).toBe(false);
  });
  it("never judges an SVG by its size: one drawn from a viewBox alone has none", () => {
    expect(logoFailedEarly("/brand/logo.svg", broken)).toBe(false);
    expect(logoFailedEarly("https://cdn.example.com/logo.SVG?v=2", broken)).toBe(false);
    expect(logoFailedEarly("data:image/svg+xml;base64,PHN2Zy8+", broken)).toBe(false);
  });
});
