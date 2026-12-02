import { describe, expect, it } from "vitest";
import { DROP_TEXT, leftOutText, photoDropBlocker, photosLeftOutText, planDrop, replaceQuestion } from "./route-drop";

const file = (name: string, type = "") => ({ name, type });

describe("what a drop on the Studio does", () => {
  it("imports a GPX, GeoJSON or JSON route, whatever the case of its extension", () => {
    for (const name of ["climb.gpx", "climb.GPX", "track.geojson", "track.json"]) {
      expect(planDrop([file(name)])).toEqual({ route: file(name), leftOut: 0 });
    }
  });

  it("takes a route by its content type when its name has no extension", () => {
    for (const type of ["application/gpx+xml", "application/geo+json", "application/json"]) {
      expect(planDrop([file("Morning climb", type)])).toEqual({ route: file("Morning climb", type), leftOut: 0 });
    }
  });

  it("goes by a name's own extension first: a known non-route extension is not rescued by its type", () => {
    expect(planDrop([file("notes.txt", "application/json")])).toEqual({ refuse: DROP_TEXT.other });
    expect(planDrop([file("Morning climb", "text/plain")])).toEqual({ refuse: DROP_TEXT.other });
  });

  it("adds JPEG, PNG and WebP photos, by type or, with no type, by extension", () => {
    const files = [file("summit.jpg", "image/jpeg"), file("hut.PNG", "image/png"), file("ridge.webp", "image/webp"), file("IMG_2.JPEG"), file("a.webp")];
    expect(planDrop(files)).toEqual({ photos: files, leftOut: 0 });
  });

  it("refuses other images and videos in words that say what is accepted", () => {
    for (const f of [file("IMG_0001.HEIC"), file("x.heic", "image/heic"), file("a.gif", "image/gif"), file("a.avif", "image/avif"),
      file("scan.tiff", "image/tiff"), file("scan.TIF"), file("clip.mp4", "video/mp4"), file("clip.MOV"), file("c.webm", "video/webm")]) {
      expect(planDrop([f])).toEqual({ refuse: DROP_TEXT.media });
    }
    expect(DROP_TEXT.media).toBe("Only JPEG, PNG or WebP photos can be added. Videos aren't supported yet.");
  });

  it("goes by a photo's type before its name: a HEIC named .jpg is refused", () => {
    expect(planDrop([file("IMG_3.jpg", "image/heic")])).toEqual({ refuse: DROP_TEXT.media });
  });

  it("adds the photos of a mixed drop and counts what was left out", () => {
    const ok = [file("a.jpg", "image/jpeg"), file("b.png", "image/png")];
    expect(planDrop([ok[0], file("clip.mov", "video/quicktime"), file("IMG.HEIC"), ok[1], file("notes.txt", "text/plain")])).toEqual({ photos: ok, leftOut: 3 });
  });

  it("still imports the route of a drop with a route and photos, naming the photos as left out", () => {
    const files = [file("a.jpg", "image/jpeg"), file("one.gpx"), file("b.jpg", "image/jpeg")];
    expect(planDrop(files)).toEqual({ route: files[1], leftOut: 2 });
  });

  it("refuses anything else as not a route", () => {
    expect(planDrop([file("notes.txt", "text/plain")])).toEqual({ refuse: DROP_TEXT.other });
    expect(planDrop([file("route.kml")])).toEqual({ refuse: DROP_TEXT.other });
    expect(DROP_TEXT.other).toBe("That file isn't a GPX or GeoJSON route.");
  });

  it("takes the first route of several and counts the rest as left out", () => {
    const files = [file("a.png", "image/png"), file("one.gpx"), file("two.gpx")];
    expect(planDrop(files)).toEqual({ route: files[1], leftOut: 2 });
  });

  it("does nothing for a drop that carried no files", () => {
    expect(planDrop([])).toBeNull();
  });

  it("names the file in the replace question and the left-out note", () => {
    expect(replaceQuestion("north-ridge.gpx")).toBe("Replace this trip's route with north-ridge.gpx?");
    expect(leftOutText("one.gpx", 1)).toBe("Only one.gpx was used: the other file was left out.");
    expect(leftOutText("one.gpx", 3)).toBe("Only one.gpx was used: the other 3 files were left out.");
  });

  it("says why files left out of a photo drop were", () => {
    expect(photosLeftOutText(1)).toBe("1 file was left out. Only JPEG, PNG or WebP photos can be added. Videos aren't supported yet.");
    expect(photosLeftOutText(4)).toBe("4 files were left out. Only JPEG, PNG or WebP photos can be added. Videos aren't supported yet.");
  });

  it("words the drop target for what is dragged", () => {
    expect(DROP_TEXT.target).toBe("Drop the route to import it");
    expect(DROP_TEXT.photosTarget).toBe("Drop photos to add them to the trip");
  });

  it("says why photos cannot be dropped yet: no trip, a trip never saved, or no route", () => {
    expect(photoDropBlocker({ draft: false, saved: false, routed: false })).toBe("Select a trip, or create a new one.");
    expect(photoDropBlocker({ draft: true, saved: false, routed: true })).toBe("Save the trip once, then add photos.");
    expect(photoDropBlocker({ draft: true, saved: true, routed: false })).toBe("Upload a route (GPX or GeoJSON) first.");
    expect(photoDropBlocker({ draft: true, saved: true, routed: true })).toBeNull();
  });
});
