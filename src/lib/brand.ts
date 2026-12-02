// The deployment's brand: each client runs their own deployment, so the brand is a setting of
// the deployment, not of a trip. Read at build time (NEXT_PUBLIC_ vars are inlined), each "" when unset.
// Written out one by one because Next only inlines literal `process.env.NEXT_PUBLIC_…` reads.
export const BRAND: { name: string; logoUrl: string; logoMotionUrl: string; url: string } = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "",
  logoUrl: process.env.NEXT_PUBLIC_BRAND_LOGO_URL ?? "",
  logoMotionUrl: process.env.NEXT_PUBLIC_BRAND_LOGO_MOTION_URL ?? "",
  url: process.env.NEXT_PUBLIC_BRAND_URL ?? "",
};

/** What the Studio's top bar shows for a brand: the logo (when set and it loaded) beside the word "Studio". */
export type StudioMark = { logo: { src: string; alt: string } | null; word: "Studio" };

/**
 * The top bar's brand. The word always shows, so a missing or broken logo never leaves an empty
 * box. The logo's alt is the brand's name, or empty when there is none (the word then says enough).
 */
export function studioMark(brand: { name: string; logoUrl: string }, logoFailed = false): StudioMark {
  const src = brand.logoUrl.trim();
  return { logo: src && !logoFailed ? { src, alt: brand.name.trim() } : null, word: "Studio" };
}

/**
 * Whether a logo that finished loading before React listened had failed. A broken image is complete
 * with no size at all; an SVG drawn from a viewBox alone can load fine with no intrinsic size, so an
 * SVG is never judged this way (its `error` event, if any, still counts).
 */
export function logoFailedEarly(src: string, img: { complete: boolean; naturalWidth: number; naturalHeight: number }): boolean {
  if (/\.svg(?:[?#]|$)/i.test(src) || /^data:image\/svg/i.test(src)) return false;
  return img.complete && img.naturalWidth === 0 && img.naturalHeight === 0;
}

/**
 * What to draw for the brand's logo. A moving logo (`src`) is used only when both addresses are set,
 * because the still one is its fallback (a failed file, reduced motion) and only where the place
 * allows motion (`still`: an exported video is captured frame by frame, so it is always the still one).
 * With no motion address this is exactly the still logo, as before.
 */
export function brandLogo(brand: { logoUrl: string; logoMotionUrl: string }, still: boolean): { src: string; stillSrc: string | null } {
  const logo = brand.logoUrl.trim(), motion = brand.logoMotionUrl.trim();
  return motion && logo && !still ? { src: motion, stillSrc: logo } : { src: logo, stillSrc: null };
}
