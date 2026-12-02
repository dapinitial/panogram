import { describe, expect, it } from "vitest";
import { checkLink, drawnLinks, LINK_ERROR, linkFor, PHOTO_LINK_MAX, prunePhotoLinks, swapLinkKeys, withPhotoLink } from "./photo-links";

describe("what a photo's link may be", () => {
  it("takes a full https address, trimmed", () => {
    expect(checkLink("  https://photos.example.com/album/42  ")).toEqual({ link: "https://photos.example.com/album/42" });
    expect(checkLink("HTTPS://Example.com/v?id=1#t")).toEqual({ link: "HTTPS://Example.com/v?id=1#t" });
  });

  it("refuses anything else in the field's words", () => {
    for (const bad of ["", "   ", "http://example.com", "javascript:alert(1)", "data:text/html,hi", "album", "example.com/a",
      "https://", "https:example.com", "ftp://example.com", "//example.com", "https:// example.com"]) {
      expect(checkLink(bad)).toEqual({ error: LINK_ERROR });
    }
    expect(LINK_ERROR).toBe("Enter a full https:// address.");
  });

  it("refuses an address with a username or password, which can disguise where it goes", () => {
    for (const bad of ["https://google.com@evil.com/", "https://user:pass@host.com/", "https://user@host.com", "https://:pw@host.com"]) {
      expect(checkLink(bad)).toEqual({ error: LINK_ERROR });
    }
  });

  it("refuses control and bidirectional-text characters, which can disguise how it reads", () => {
    const chars = [0x00, 0x09, 0x1f, 0x7f, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069];
    for (const c of chars) {
      expect(checkLink(`https://example.com/a${String.fromCharCode(c)}b`)).toEqual({ error: LINK_ERROR });
      expect(linkFor({ a: `https://example.com/${String.fromCharCode(c)}` }, "a")).toBeNull();
    }
    expect(checkLink("https://example.com/caf\u00e9")).toEqual({ link: "https://example.com/caf\u00e9" });
  });

  it("refuses an address longer than 500 characters", () => {
    const at = (n: number) => "https://e.com/" + "a".repeat(n - "https://e.com/".length);
    expect(checkLink(at(PHOTO_LINK_MAX))).toEqual({ link: at(PHOTO_LINK_MAX) });
    expect(checkLink(at(PHOTO_LINK_MAX + 1))).toEqual({ error: LINK_ERROR });
    expect(PHOTO_LINK_MAX).toBe(500);
  });
});

describe("the link drawn for a photo", () => {
  it("is the stored link when it is valid", () => {
    expect(linkFor({ a: "https://e.com/x" }, "a")).toBe("https://e.com/x");
  });
  it("is nothing for a photo with none, no links at all, or a stored link that is not valid (a saved trip is not trusted)", () => {
    expect(linkFor({ a: "https://e.com/x" }, "b")).toBeNull();
    expect(linkFor(undefined, "a")).toBeNull();
    for (const bad of ["javascript:alert(1)", "http://e.com", " ", 42, null]) expect(linkFor({ a: bad } as unknown as Record<string, string>, "a")).toBeNull();
    expect(linkFor("nope" as unknown as Record<string, string>, "a")).toBeNull();
    expect(linkFor({ a: "https://google.com@evil.com/" }, "a")).toBeNull();
    expect(linkFor({ ["__proto__"]: "https://e.com" }, "toString")).toBeNull();
  });
});

describe("setting and dropping links", () => {
  it("sets, changes and removes one photo's link; an empty map is no map", () => {
    const one = withPhotoLink(undefined, "a", "https://e.com/1");
    expect(one).toEqual({ a: "https://e.com/1" });
    expect(withPhotoLink(one, "a", "https://e.com/2")).toEqual({ a: "https://e.com/2" });
    expect(withPhotoLink({ ...one, b: "https://e.com/b" }, "a", undefined)).toEqual({ b: "https://e.com/b" });
    expect(withPhotoLink(one, "a", undefined)).toBeUndefined();
    expect(withPhotoLink(undefined, "a", undefined)).toBeUndefined();
  });

  it("keeps only the links of photos still in the trip", () => {
    const links = { a: "https://e.com/a", b: "https://e.com/b" };
    expect(prunePhotoLinks(links, ["a", "c"])).toEqual({ a: "https://e.com/a" });
    expect(prunePhotoLinks(links, ["a", "b"])).toBe(links);
    expect(prunePhotoLinks(links, [])).toBeUndefined();
    expect(prunePhotoLinks(undefined, ["a"])).toBeUndefined();
  });

  it("moves a link from a local preview's address to its uploaded one", () => {
    const links = { "blob:x": "https://e.com/a", kept: "https://e.com/k" };
    expect(swapLinkKeys(links, new Map([["blob:x", "https://cdn/x.jpg"]]))).toEqual({ "https://cdn/x.jpg": "https://e.com/a", kept: "https://e.com/k" });
    expect(swapLinkKeys(links, new Map())).toBe(links);
    expect(swapLinkKeys(undefined, new Map([["blob:x", "y"]]))).toBeUndefined();
  });
});

describe("the links a film may draw", () => {
  it("are the valid ones, or none at all, so a trip without a valid link draws nothing new", () => {
    expect(drawnLinks({ a: "https://e.com/a", b: "javascript:alert(1)" })).toEqual({ a: "https://e.com/a" });
    expect(drawnLinks({ b: "http://e.com" })).toBeUndefined();
    expect(drawnLinks({})).toBeUndefined();
    expect(drawnLinks(undefined)).toBeUndefined();
    expect(drawnLinks(["https://e.com"] as unknown as Record<string, string>)).toBeUndefined();
  });
});
