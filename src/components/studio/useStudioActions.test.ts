import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Trip } from "@/lib/db";

// No database: the writers are spies, so the test sees whether a save would have been sent.
const createTrip = vi.fn(), updateTrip = vi.fn();
vi.mock("@/lib/db", () => ({ createTrip, updateTrip, loadTrips: vi.fn(), deleteTrip: vi.fn(), loadTripEditors: vi.fn(), grantTripEditor: vi.fn(), inviteTripEditor: vi.fn(), loadTripInvites: vi.fn(), revokeTripInvite: vi.fn() }));
vi.mock("@/lib/telemetry", () => ({ track: vi.fn() }));
vi.mock("@/lib/plot-import", () => ({ importPlotFile: vi.fn() }));

const { importPlotFile } = await import("@/lib/plot-import");
const studioActions = (await import("./useStudioActions")).useStudioActions();
const { blankDraft, useStudio } = await import("./useStudio");

const draft = (photos: string[], tray?: string[]) => ({
  ...blankDraft(), id: "1d60f21d-256c-4d6a-b98c-5b2cbec6c4a2", title: "Pico",
  route: [[{ lat: 19, lng: -97, ele: null }, { lat: 19.01, lng: -97, ele: null }]],
  markers: [{ lat: 19, lng: -97, label: "Hut", poiType: "other" as const, photos }],
  fly: tray ? { reel: { unplacedPhotos: tray } } : {},
});

describe("saving a trip with photos", () => {
  beforeEach(() => { useStudio.setState(useStudio.getInitialState()); createTrip.mockReset(); updateTrip.mockReset(); });

  it("refuses a local preview URL on a marker or in the tray, and sends nothing", async () => {
    for (const d of [draft(["blob:http://localhost:3000/abc"]), draft(["https://x.supabase.co/a.jpg"], ["blob:http://localhost:3000/def"])]) {
      useStudio.setState({ draft: d, dirty: true });
      await studioActions.save();
      expect(useStudio.getState().error).toMatch(/never uploaded/);
      expect(useStudio.getState().busy).toBe(false);
    }
    expect(updateTrip).not.toHaveBeenCalled(); expect(createTrip).not.toHaveBeenCalled();
  });

  it("sends a trip whose photos are all uploaded", async () => {
    updateTrip.mockResolvedValue({ error: "stub" });
    useStudio.setState({ draft: draft(["https://x.supabase.co/a.jpg"]), dirty: true });
    await studioActions.save();
    expect(updateTrip).toHaveBeenCalledOnce();
  });
});

describe("saving a trip the old Studio made", () => {
  beforeEach(() => { useStudio.setState(useStudio.getInitialState()); updateTrip.mockReset(); });

  // Save parity: no `fly.reel`, markers with only lat/lng/label/poiType. Opened and saved untouched,
  // the database is sent exactly what was loaded: no reel key, no added fields.
  it("sends back exactly the fly and markers it loaded", async () => {
    updateTrip.mockResolvedValue({ error: "stub" });
    const fly = { intro: "space" as const, pitch: 60 }, markers = [{ lat: 19, lng: -97, label: "Hut", poiType: "camp" as const }, { lat: 19.005, lng: -97, label: "Rap", poiType: "rappel" as const }];
    const old = { id: "1d60f21d-256c-4d6a-b98c-5b2cbec6c4a2", slug: "pico", title: "Pico", region: "MX", route: draft([]).route, markers, color: "#57eaff",
      summitM: 5000, distanceM: 1, gainM: 1, autoplay: true, published: true, fly, createdAt: "2025-01-01" } as Trip;
    const loaded = structuredClone({ fly, markers });
    useStudio.getState().selectTrip(old);
    await studioActions.save();
    expect(updateTrip).toHaveBeenCalledOnce();
    const sent = updateTrip.mock.calls[0][1];
    expect(sent.fly).toStrictEqual(loaded.fly); expect("reel" in sent.fly).toBe(false);
    expect(sent.markers).toStrictEqual(loaded.markers);
  });

  // The Share section's "Reel style" switch and the Look panel's Camera pills, turned on then off before saving, leave no trace.
  it("sends back exactly the fly it loaded after the Reel style switch and the Fly-by camera go on and off", async () => {
    updateTrip.mockResolvedValue({ error: "stub" });
    for (const fly of [{ intro: "space" as const, pitch: 60 }, { pitch: 60, reel: { story: "day" as const, units: "metric" as const } }]) {
      updateTrip.mockClear();
      const old = { id: "1d60f21d-256c-4d6a-b98c-5b2cbec6c4a2", slug: "pico", title: "Pico", region: "MX", route: draft([]).route, markers: [], color: "#57eaff",
        summitM: 5000, distanceM: 1, gainM: 1, autoplay: true, published: true, fly, createdAt: "2025-01-01" } as Trip;
      const loaded = structuredClone(fly);
      useStudio.getState().selectTrip(old);
      useStudio.getState().patchReel({ defaultView: "reel" });
      expect(useStudio.getState().draft?.fly.reel?.defaultView).toBe("reel");
      useStudio.getState().patchReel({ camera: "flyby" });
      expect(useStudio.getState().draft?.fly.reel?.camera).toBe("flyby");
      useStudio.getState().patchReel({ defaultView: undefined });
      useStudio.getState().patchReel({ camera: undefined });
      await studioActions.save();
      expect(updateTrip).toHaveBeenCalledOnce();
      expect(updateTrip.mock.calls[0][1].fly).toStrictEqual(loaded);
    }
  });
});

describe("the Reel style switch, on then off", () => {
  beforeEach(() => { useStudio.setState(useStudio.getInitialState()); updateTrip.mockReset(); });

  // On chooses the Fly-by camera; off removes only the switch (reel-style.ts). The camera choice stays, so the
  // trip is saved with it: the one difference from what was loaded, and the reel's Camera pills show it.
  it("leaves the Fly-by camera chosen and nothing else", async () => {
    updateTrip.mockResolvedValue({ error: "stub" });
    const { reelStylePatch } = await import("./reel-style");
    const fly = { pitch: 60, reel: { story: "day" as const } };
    const old = { id: "1d60f21d-256c-4d6a-b98c-5b2cbec6c4a2", slug: "pico", title: "Pico", region: "MX", route: draft([]).route, markers: [], color: "#57eaff",
      summitM: 5000, distanceM: 1, gainM: 1, autoplay: true, published: true, fly, createdAt: "2025-01-01" } as Trip;
    useStudio.getState().selectTrip(old);
    useStudio.getState().patchReel(reelStylePatch(true));
    useStudio.getState().patchReel(reelStylePatch(false));
    await studioActions.save();
    expect(updateTrip.mock.calls[0][1].fly).toStrictEqual({ pitch: 60, reel: { story: "day", camera: "flyby" } });
  });
});

describe("importing a route file", () => {
  beforeEach(() => { useStudio.setState(useStudio.getInitialState()); vi.mocked(importPlotFile).mockReset(); });
  const plot = { title: "File", route: [[{ lat: 1, lng: 2, ele: 10 }, { lat: 1.01, lng: 2, ele: 20 }]], markers: [], distanceM: 1, gainM: 10 };

  it("applies to the trip it was started on", async () => {
    vi.mocked(importPlotFile).mockResolvedValue({ plot, format: "gpx" } as never);
    useStudio.getState().newTrip();
    expect(await studioActions.importFile(new File(["x"], "a.gpx"))).toBe("gpx");
    expect(useStudio.getState().draft!.route).toBe(plot.route);
  });
  it("does nothing to a trip opened while the file was read, and says so", async () => {
    let finish: (v: unknown) => void = () => {};
    vi.mocked(importPlotFile).mockReturnValue(new Promise((r) => { finish = r; }) as never);
    useStudio.getState().newTrip();
    const pending = studioActions.importFile(new File(["x"], "a.gpx"));
    useStudio.getState().selectTrip({ ...draft([]), id: "2", slug: "other", title: "Other", route: [], createdAt: "" } as unknown as Trip);
    finish({ plot, format: "gpx" });
    expect(await pending).toBeNull();
    expect(useStudio.getState().draft!.title).toBe("Other"); expect(useStudio.getState().draft!.route).toEqual([]);
    expect(useStudio.getState().dirty).toBe(false); expect(useStudio.getState().error).toMatch(/not used/);
  });
});
