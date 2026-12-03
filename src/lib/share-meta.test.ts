import { describe, expect, it } from "vitest";
import { shareMeta } from "./share-meta";

const title = "Panogram — stand in the world";
const description = "Immersive social for panoramic media.";
const base = new URL("https://example.org");

describe("shareMeta", () => {
  const m = shareMeta(title, description, base);

  it("gives Open Graph a website with the page's title, description and the site's name", () => {
    expect(m.openGraph).toMatchObject({ type: "website", title, description, siteName: "Panogram" });
  });

  it("gives the still preview: 1200 x 630 PNG with words saying what is in it", () => {
    expect(m.openGraph.images).toEqual([
      { url: "https://example.org/og/share.png", width: 1200, height: 630, type: "image/png", alt: expect.stringMatching(/\w{3,}/) },
    ]);
  });

  it("gives the moving preview beside it: the MP4 at the same size, also as the secure address", () => {
    expect(m.openGraph.videos).toEqual([
      { url: "https://example.org/og/share.mp4", secureUrl: "https://example.org/og/share.mp4", width: 1200, height: 630, type: "video/mp4" },
    ]);
  });

  it("gives Twitter/X the large-image card with the same title, description and picture", () => {
    expect(m.twitter).toEqual({ card: "summary_large_image", title, description, images: m.openGraph.images });
  });

  it("makes every address absolute on the given base: Next resolves og:image against metadataBase but not og:video", () => {
    const local = shareMeta(title, description, new URL("http://localhost:3000"));
    expect(local.openGraph.videos[0].url).toBe("http://localhost:3000/og/share.mp4");
    expect(local.openGraph.images[0].url).toBe("http://localhost:3000/og/share.png");
  });
});
