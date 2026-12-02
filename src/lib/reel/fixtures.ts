import type { MapRoutePoint } from "../db";

/** A straight ramp due north from (19, -97), for tests: easy to know the right answer by eye. */
export function rampRoute(opts: { points?: number; stepM?: number; startEle?: number; topEle?: number } = {}): MapRoutePoint[][] {
  const { points = 101, stepM = 100, startEle = 3000, topEle = 5000 } = opts;
  const route: MapRoutePoint[] = [];
  for (let i = 0; i < points; i++) {
    const k = points > 1 ? i / (points - 1) : 0;
    route.push({ lat: 19 + (i * stepM) / 111320, lng: -97, ele: startEle + (topEle - startEle) * k });
  }
  return [route];
}
