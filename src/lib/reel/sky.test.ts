import { describe, expect, it } from "vitest";
import { skyAt, todForStory, todFromSunAltitude } from "./sky";

describe("reel sky", () => {
  it("maps the sun's height to time of day", () => {
    expect(todFromSunAltitude(-20)).toBe(0);
    expect(todFromSunAltitude(-6)).toBeCloseTo(0.5);
    expect(todFromSunAltitude(0)).toBeCloseTo(0.8);
    expect(todFromSunAltitude(30)).toBe(1);
    expect(todFromSunAltitude(-9)).toBeCloseTo(0.25);
  });
  it("keeps a day story in daylight", () => expect(todForStory("day", 0.1)).toBe(1));
  it("starts an alpine start at night and ends in day", () => {
    expect(todForStory("alpine-start", 0)).toBe(0);
    expect(todForStory("alpine-start", 1)).toBeGreaterThan(0.8);
  });
  it("has stars only at night", () => { expect(skyAt(0).stars).toBeGreaterThan(0); expect(skyAt(1).stars).toBe(0); });
  it("keyframes the light direction like the spike", () => {
    expect(skyAt(0).sunDir).toBe(290);
    expect(skyAt(1).sunDir).toBe(130);
    const mid = skyAt(0.25).sunDir; // between the 290 and 200 keyframes
    expect(mid).toBeGreaterThan(200);
    expect(mid).toBeLessThan(290);
  });
});
