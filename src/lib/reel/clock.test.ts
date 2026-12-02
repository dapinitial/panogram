import { describe, expect, it } from "vitest";
import { clockLabel, hasRealDay, hasTimes, instantAt, minutesAt, overnightNote, utcOffsetMin } from "./clock";

const cfg = { date: "2026-07-14", startClock: "01:00", summitClock: "07:05" };

describe("reel clock", () => {
  it("labels the start and the top", () => { expect(clockLabel(cfg, 0)).toBe("1:00 AM"); expect(clockLabel(cfg, 1)).toBe("7:05 AM"); });
  it("runs evenly between", () => expect(clockLabel(cfg, 0.5)).toBe("4:02 AM"));
  it("turns local time into an instant from the longitude", () => expect(instantAt(cfg, 0, -97.27)!.toISOString()).toBe("2026-07-14T07:00:00.000Z"));
  it("uses the editor's time zone when given", () => expect(instantAt({ ...cfg, utcOffsetMin: -300 }, 0, -97.27)!.toISOString()).toBe("2026-07-14T06:00:00.000Z"));
  it("guesses the zone in whole hours from where the route starts, unless the editor set one", () => {
    expect(utcOffsetMin({}, -112.4)).toBe(-420); expect(utcOffsetMin({}, -112.6)).toBe(-480); expect(utcOffsetMin({}, 3)).toBe(0); expect(Object.is(utcOffsetMin({}, -3), 0)).toBe(true);
    expect(utcOffsetMin({ utcOffsetMin: 330 }, -112.4)).toBe(330); expect(utcOffsetMin({}, undefined)).toBe(0);
  });
  it("says in words when it reads the times as an overnight climb", () => {
    expect(overnightNote({ startClock: "21:00", summitClock: "07:00" })).toBe("Read as an overnight climb: starts 21:00, tops out 07:00 the next day.");
    expect(overnightNote({ startClock: "9:00", summitClock: "07:00" })).toBe("Read as an overnight climb: starts 09:00, tops out 07:00 the next day.");
    expect(overnightNote({ startClock: "07:00", summitClock: "07:00" })).toBe("Both times are 07:00, so the clock stands still for the whole climb.");
    expect(overnightNote({ startClock: "01:00", summitClock: "07:05" })).toBeNull();
    expect(overnightNote({ startClock: "21:00" })).toBeNull(); expect(overnightNote({ startClock: "nonsense", summitClock: "07:00" })).toBeNull();
  });
  it("counts an overnight climb forward", () => {
    const o = { startClock: "22:00", summitClock: "04:00" };
    expect(minutesAt(o, 1)).toBe(1680);
    expect(clockLabel(o, 0.5)).toBe("1:00 AM");
  });
  it("shows no clock with one time missing", () => {
    expect(hasTimes({ startClock: "01:00" })).toBe(false);
    expect(clockLabel({ startClock: "01:00" }, 0.3)).toBeNull();
  });
  it("has no real day without a date", () => {
    expect(hasRealDay({ startClock: "01:00", summitClock: "07:05" })).toBe(false);
    expect(instantAt({ startClock: "01:00", summitClock: "07:05" }, 0, 0)).toBeNull();
  });
  it("rejects nonsense", () => {
    expect(hasTimes({ startClock: "25:99", summitClock: "07:05" })).toBe(false);
    expect(hasRealDay({ ...cfg, date: "tomorrow" })).toBe(false);
  });
});
