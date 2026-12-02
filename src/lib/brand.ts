// The deployment's brand: each client runs their own deployment, so the brand is a setting of
// the deployment, not of a trip. Read at build time (NEXT_PUBLIC_ vars are inlined), each "" when unset.
// Written out one by one because Next only inlines literal `process.env.NEXT_PUBLIC_…` reads.
export const BRAND: { name: string; logoUrl: string; url: string } = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "",
  logoUrl: process.env.NEXT_PUBLIC_BRAND_LOGO_URL ?? "",
  url: process.env.NEXT_PUBLIC_BRAND_URL ?? "",
};
