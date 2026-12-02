import { describe, expect, it } from "vitest";
import { STILL_ADDING, addedText, capText, failedText, pendingText, uploadFailedText, uploadingText } from "./photo-words";

describe("the words for adding photos", () => {
  it("says where the photos went, singular forms right, no zero parts", () => {
    expect(addedText(12, 9)).toBe("12 photos added: 9 on the route, 3 in Unplaced.");
    expect(addedText(5, 5)).toBe("5 photos added: 5 on the route.");
    expect(addedText(3, 0)).toBe("3 photos added: 3 in Unplaced.");
    expect(addedText(1, 1)).toBe("1 photo added: 1 on the route.");
    expect(addedText(1, 0)).toBe("1 photo added: 1 in Unplaced.");
    expect(addedText(2, 1)).toBe("2 photos added: 1 on the route, 1 in Unplaced.");
  });

  it("says why photos added to one place went to Unplaced: the marker was full", () => {
    expect(addedText(10, 8, 2)).toBe("10 photos added: 8 on the route, 2 in Unplaced (a marker holds 8).");
    expect(addedText(3, 3, 0)).toBe("3 photos added: 3 on the route.");
  });

  it("gives that reason only for the photos it is true of, never guessed", () => {
    expect(addedText(4, 1, 0)).toBe("4 photos added: 1 on the route, 3 in Unplaced.");
    expect(addedText(4, 1, 1)).toBe("4 photos added: 1 on the route, 3 in Unplaced (1 because a marker holds 8).");
  });

  it("names a second add that came while one was running, wherever it came from", () => {
    expect(STILL_ADDING).toBe("Still adding the last photos. Add the others again in a moment.");
  });

  it("keeps the cap's note and the failure line as they were", () => {
    expect(capText(30, 24)).toBe("Only 24 photos are added at a time: add the other 6 in another go.");
    expect(capText(25, 24)).toBe("Only 24 photos are added at a time: add the last one in another go.");
    expect(capText(24, 24)).toBe("");
    expect(failedText(["Only JPEG, PNG or WebP photos can be added."], 3)).toBe("1 of 3 photos could not be added. Only JPEG, PNG or WebP photos can be added.");
    expect(failedText(["x"], 1)).toBe("1 of 1 photo could not be added. x");
  });
});

describe("the words for photos kept on this computer", () => {
  it("counts the photos waiting for Save", () => {
    expect(pendingText(0)).toBe("");
    expect(pendingText(1)).toBe("1 photo is on this computer only. It uploads when you save.");
    expect(pendingText(3)).toBe("3 photos are on this computer only. They upload when you save.");
  });

  it("shows the uploads' progress while saving", () => {
    expect(uploadingText(1, 3)).toBe("Uploading 2 of 3…");
    expect(uploadingText(3, 3)).toBe("Uploading 3 of 3…");
  });

  it("says how many uploads failed and why, and that nothing was saved", () => {
    expect(uploadFailedText(["The upload was refused. Check you are signed in as an editor."], 3))
      .toBe("1 of 3 photos could not be uploaded, so the trip was not saved. The upload was refused. Check you are signed in as an editor.");
    expect(uploadFailedText(["Sign in to add photos.", "Sign in to add photos."], 2))
      .toBe("2 of 2 photos could not be uploaded, so the trip was not saved. Sign in to add photos.");
    expect(uploadFailedText(["x"], 1)).toBe("1 of 1 photo could not be uploaded, so the trip was not saved. x");
  });
});
