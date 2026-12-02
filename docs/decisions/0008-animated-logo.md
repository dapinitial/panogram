# 0008: The animated logo is an optional SVG, still wherever motion is wrong

**What.** `NEXT_PUBLIC_BRAND_LOGO_MOTION_URL` names an animated SVG of the logo. `brandLogo()` in `src/lib/brand.ts`
picks what to draw; `BrandLogo` draws it in the Studio's top bar and the film's corner. It moves only when both the
motion and the still address are set. Unset, nothing changes.

**Why an SVG.** It is one small file (about 66 KB), sharp at any size, has a transparent background over the map, and
needs no player or script (SMIL only). A GIF has no real transparency and blurs; a video needs a decoder per logo and
a background.

**Why the still logo stays.** People who ask for reduced motion get it (`<picture>` source). If the motion file fails to
load, it is drawn instead of nothing. The export mode of the film captures frame by frame, so a moving logo would be
a different logo in every frame: exports always use the still one.

**Not built: true randomness.** The loops run on co-prime clocks (47 s, 13.1 s, 9.7 s ...), so the pattern takes
minutes to repeat, but it does repeat.

**Rejected.** Swapping the PNG for the SVG outright (no fallback, changes every deployment).
