// The reel's on-screen clock. It only exists when the editor typed both times;
// nothing here invents a time the editor did not enter.
import type { ReelConfig } from "./types";

type Times = Pick<ReelConfig, "startClock" | "summitClock">;

/** "HH:MM" → minutes after midnight, or null when it isn't a real time. */
function parseClock(s: string | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s ?? "");
  if (!m) return null;
  const h = +m[1], min = +m[2];
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** "YYYY-MM-DD" → [y, m, d], or null when it isn't a real calendar day. */
function parseDate(s: string | undefined): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? [y, mo, d] : null;
}

/** Date-independent: both clocks parse as HH:MM. */
export function hasTimes(cfg: Times): boolean {
  return parseClock(cfg.startClock) !== null && parseClock(cfg.summitClock) !== null;
}

/** Times and a valid date: the only case where the real sun may drive the sky. */
export function hasRealDay(cfg: ReelConfig): boolean {
  return hasTimes(cfg) && parseDate(cfg.date) !== null;
}

/**
 * Minutes after local midnight of the start day at route progress `u` (0..1).
 * A summit time before the start time means the climb crossed midnight, so it
 * may exceed 1440. Keyed to the route's progress, so the clock holds still
 * while the climb pauses for photos.
 */
export function minutesAt(cfg: Times, u: number): number | null {
  const start = parseClock(cfg.startClock), summit = parseClock(cfg.summitClock);
  if (start === null || summit === null) return null;
  const end = summit < start ? summit + 1440 : summit;
  return start + (end - start) * Math.min(1, Math.max(0, u));
}

/** "1:00 AM", minutes rounded down. */
export function clockLabel(cfg: Times, u: number): string | null {
  const m = minutesAt(cfg, u);
  if (m === null) return null;
  const whole = Math.floor(m) % 1440;
  const h = Math.floor(whole / 60);
  return `${h % 12 || 12}:${String(whole % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * What the clock understood, in words, when the top-out time is not after the start time on the
 * clock: an overnight climb (night climbs are the point), or a clock that stands still. Null otherwise.
 */
export function overnightNote(cfg: Times): string | null {
  const start = parseClock(cfg.startClock), summit = parseClock(cfg.summitClock);
  if (start === null || summit === null || summit > start) return null;
  if (summit === start) return `Both times are ${hhmm(start)}, so the clock stands still for the whole climb.`;
  return `Read as an overnight climb: starts ${hhmm(start)}, tops out ${hhmm(summit)} the next day.`;
}

/**
 * The mountain's offset from UTC in minutes: the editor's, or else one guess for the whole reel from
 * the longitude where the route starts (`startLng`), in whole hours. The guess knows nothing of borders
 * or daylight saving, so it can be an hour out. The engine and the Studio's Look panel both use this.
 */
export function utcOffsetMin(cfg: Pick<ReelConfig, "utcOffsetMin">, startLng: number | undefined): number {
  return cfg.utcOffsetMin ?? (startLng === undefined ? 0 : Math.round(startLng / 15) * 60 || 0); // `|| 0`: never -0
}

/** The UTC instant at progress `u`, in the zone utcOffsetMin gives for a route starting at `startLng`. */
export function instantAt(cfg: ReelConfig, u: number, startLng: number): Date | null {
  const day = parseDate(cfg.date), m = minutesAt(cfg, u);
  if (!day || m === null) return null;
  return new Date(Date.UTC(day[0], day[1] - 1, day[2]) + (m - utcOffsetMin(cfg, startLng)) * 60000);
}
