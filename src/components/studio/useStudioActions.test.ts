import { beforeEach, describe, expect, it, vi } from "vitest";

// No database: the writers are spies, so the test sees whether a save would have been sent.
const createTrip = vi.fn(), updateTrip = vi.fn();
vi.mock("@/lib/db", () => ({ createTrip, updateTrip, loadTrips: vi.fn(), deleteTrip: vi.fn(), loadTripEditors: vi.fn(), grantTripEditor: vi.fn(), inviteTripEditor: vi.fn(), loadTripInvites: vi.fn(), revokeTripInvite: vi.fn() }));
vi.mock("@/lib/telemetry", () => ({ track: vi.fn() }));
vi.mock("@/lib/plot-import", () => ({ importPlotFile: vi.fn() }));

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
