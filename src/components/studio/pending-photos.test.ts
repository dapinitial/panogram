import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetAll, forgetMissing, forgetUnheld, isPending, keepPending, pendingFile } from "./pending-photos";
import { blankDraft, useStudio } from "./useStudio";

const file = (name: string) => new File([name], name, { type: "image/jpeg" });

describe("photos kept on this computer until Save", () => {
  afterEach(() => { forgetAll(); vi.restoreAllMocks(); });

  it("holds the resized file under a local address", () => {
    const f = file("a"), url = keepPending(f);
    expect(url).toMatch(/^blob:/);
    expect(isPending(url)).toBe(true);
    expect(pendingFile(url)).toBe(f);
    expect(isPending("https://cdn/a.jpg")).toBe(false);
  });

  it("forgets, and releases, the photos no longer in the draft", () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const a = keepPending(file("a")), b = keepPending(file("b"));
    forgetMissing([a, "https://cdn/x.jpg"]);
    expect(isPending(a)).toBe(true); expect(isPending(b)).toBe(false);
    expect(revoke).toHaveBeenCalledWith(b); expect(revoke).not.toHaveBeenCalledWith(a);
  });

  it("keeps what the open draft still holds when the Studio's view goes, since the draft outlives it", () => {
    const a = keepPending(file("a")), b = keepPending(file("b"));
    useStudio.setState({ draft: { ...blankDraft(), markers: [{ lat: 0, lng: 0, label: "Hut", poiType: "camp", photos: [a] }] } });
    forgetUnheld();
    expect(isPending(a)).toBe(true); expect(isPending(b)).toBe(false);
    useStudio.setState({ draft: null });
    expect(isPending(a)).toBe(false); // and the draft going releases the rest
  });

  it("forgets every one when the page goes", () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const a = keepPending(file("a")), b = keepPending(file("b"));
    forgetAll();
    expect(isPending(a) || isPending(b)).toBe(false);
    expect(revoke).toHaveBeenCalledTimes(2);
  });
});
