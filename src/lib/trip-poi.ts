import { POI, type PoiType } from "./types";

// Trip markers know four more kinds than annotations do. They live here, not in
// POI, so the annotation list (and its picker) stays exactly as it was.
export type TripPoiType = PoiType | "toilet" | "climb_start" | "register" | "meetup";

export const TRIP_POI: Record<TripPoiType, { label: string; safetyCritical: boolean }> = {
  ...POI,
  toilet:      { label: "Toilet",           safetyCritical: false },
  climb_start: { label: "Start of climb",   safetyCritical: false },
  register:    { label: "Summit register",  safetyCritical: false },
  // Where people regroup in an emergency: life-adjacent, so it renders unverified (protocol 9).
  meetup:      { label: "Emergency meetup", safetyCritical: true },
};

/** Lookup that never throws: a type this build does not know (an inherited name like "constructor" too) falls back to "other". */
export function tripPoi(type: string): { label: string; safetyCritical: boolean } {
  return Object.hasOwn(TRIP_POI, type) ? TRIP_POI[type as TripPoiType] : TRIP_POI.other;
}
