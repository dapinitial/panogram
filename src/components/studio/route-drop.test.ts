import { describe, expect, it } from "vitest";
import { DROP_TEXT, leftOutText, planDrop, replaceQuestion } from "./route-drop";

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

  it("sends photos to the Markers panel, by type or by extension", () => {
    expect(planDrop([file("summit.jpg", "image/jpeg")])).toEqual({ refuse: DROP_TEXT.photos });
    expect(planDrop([file("IMG_0001.HEIC")])).toEqual({ refuse: DROP_TEXT.photos });
    expect(DROP_TEXT.photos).toBe("Drop photos in the Markers panel.");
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
});
