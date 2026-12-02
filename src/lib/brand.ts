// The deployment's brand: each client runs their own deployment, so the brand is a setting of
// the deployment, not of a trip. Read at build time (NEXT_PUBLIC_ vars are inlined), each "" when unset.
// Written out one by one because Next only inlines literal `process.env.NEXT_PUBLIC_…` reads.
export const BRAND: { name: string; logoUrl: string; url: string } = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "",
  logoUrl: process.env.NEXT_PUBLIC_BRAND_LOGO_URL ?? "",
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
