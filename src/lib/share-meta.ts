// The site's link preview: what Messages, Slack, WhatsApp and X show when someone pastes a link to it.
// A still picture (every app shows it) and, beside it, a short silent loop of the reel as an MP4
// (`og:video`), which Messages plays muted and looping; apps that do not play video keep the still.
// Why a video beside a still, and how the clip is remade: docs/decisions/0009-animated-link-preview.md.
// Every address is made absolute here on the layout's `metadataBase`: Next 16 resolves `og:image`
// against it but writes `og:video` exactly as given, and a relative address is no use to a crawler.

const SIZE = { width: 1200, height: 630 } as const;
const ALT = "A bird's-eye view of a bright trail climbing a rocky mountainside on Pico de Orizaba, "
  + "with the climb's elevation, distance and slope on the left";

/** The Open Graph and Twitter parts of the root metadata, for the given title, description and site base. */
export function shareMeta(title: string, description: string, base: URL) {
  const at = (path: string) => new URL(path, base).href;
  const image = { url: at("/og/share.png"), ...SIZE, type: "image/png", alt: ALT };
  const video = { url: at("/og/share.mp4"), secureUrl: at("/og/share.mp4"), ...SIZE, type: "video/mp4" };
  return {
    openGraph: { type: "website" as const, title, description, siteName: "Panogram", images: [image], videos: [video] },
    twitter: { card: "summary_large_image" as const, title, description, images: [image] },
  };
}
