import { describe, expect, it } from "vitest";
import { POI } from "@/lib/types";
import { TRIP_POI, tripPoi } from "@/lib/trip-poi";

describe("TRIP_POI", () => {
  it("contains every annotation type unchanged", () => {
    for (const k of Object.keys(POI) as (keyof typeof POI)[]) expect(TRIP_POI[k]).toEqual(POI[k]);
  });
  it("adds the four trip-only types", () => {
    expect(TRIP_POI.toilet.label).toBe("Toilet");
    expect(TRIP_POI.climb_start.label).toBe("Start of climb");
    expect(TRIP_POI.register.label).toBe("Summit register");
    expect(TRIP_POI.meetup).toEqual({ label: "Emergency meetup", safetyCritical: true });
  });
  it("does not widen the annotation list", () => expect("toilet" in POI).toBe(false));
  it("falls back for a type it does not know, inherited names included", () => {
    for (const t of ["heliport", "constructor", "toString", "__proto__", "hasOwnProperty"]) expect(tripPoi(t), t).toEqual(TRIP_POI.other);
  });
});
