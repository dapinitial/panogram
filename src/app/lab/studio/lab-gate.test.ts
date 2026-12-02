import { describe, expect, it } from "vitest";
import { labGate } from "./lab-gate";

describe("dev page gate", () => {
  it("shows nothing while checking, refuses a session, opens only for a signed-out visitor", () => {
    expect(labGate(undefined)).toBe("checking");
    expect(labGate(true)).toBe("signed-in");
    expect(labGate(false)).toBe("open");
  });
});
