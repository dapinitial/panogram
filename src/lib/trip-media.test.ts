import { beforeEach, describe, expect, it, vi } from "vitest";

// No real client and no network: browserSupabase is a stub whose session is empty.
const from = vi.fn();
const getSession = vi.fn(async () => ({ data: { session: null } }));
vi.mock("./supabase-browser", () => ({ browserSupabase: () => ({ auth: { getSession }, storage: { from } }) }));

const { resizeTripPhoto, uploadTripPhoto, UNREADABLE, CANNOT_RESIZE } = await import("./trip-media");
const file = (type: string) => new File([new Uint8Array([1, 2, 3])], "x", { type });

describe("trip photos", () => {
  beforeEach(() => { from.mockClear(); getSession.mockClear(); });

  it("asks storage nothing without a session", async () => {
    expect(await uploadTripPhoto("1d60f21d-256c-4d6a-b98c-5b2cbec6c4a2", file("image/jpeg"))).toEqual({ error: "Sign in to add photos." });
    expect(getSession).toHaveBeenCalledOnce();
    expect(from).not.toHaveBeenCalled();
  });

  it("refuses anything but JPEG, PNG and WebP by its type, before decoding", async () => {
    const decode = vi.fn();
    vi.stubGlobal("createImageBitmap", decode);
    try {
      for (const t of ["image/gif", "image/bmp", "image/avif", "image/heic", "image/x-icon", "", "text/plain"]) {
        expect(await resizeTripPhoto(file(t))).toEqual({ error: UNREADABLE });
      }
      expect(decode).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("says so honestly when the browser cannot resize at all", async () => {
    // Node has no createImageBitmap: an accepted type gets the "cannot resize" line, not the type line.
    expect(await resizeTripPhoto(file("image/png"))).toEqual({ error: CANNOT_RESIZE });
  });
});
