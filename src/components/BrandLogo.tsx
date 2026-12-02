"use client";

import { useEffect, useRef, useState } from "react";
import { logoFailedEarly } from "@/lib/brand";

// The brand's logo, for every place that draws it (the Studio's top bar, the film's corner).
// `stillSrc` is set only when `src` is the moving logo: it is what people who ask for reduced motion
// get (a <picture> source), and what is drawn if the moving file fails to load. Without it this is the
// plain <img> it always was. `onFailed` fires when the logo that is left has failed.
export default function BrandLogo({ src, stillSrc, alt, className, onFailed }: {
  src: string; stillSrc: string | null; alt: string; className?: string; onFailed?: () => void;
}) {
  const [motionFailed, setMotionFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const moving = !!stillSrc && !motionFailed;
  // A logo that failed before React was listening (the server-rendered page) never fires onError here.
  // The moving file declares a size, so "complete with no size" means failed; the still one is judged
  // by logoFailedEarly.
  useEffect(() => {
    const el = img.current;
    if (!el) return;
    if (moving) { if (el.complete && el.naturalWidth === 0) setMotionFailed(true); }
    else if (logoFailedEarly(el.src, el)) onFailed?.();
  }, [moving, onFailed]);
  const onError = () => { if (moving) setMotionFailed(true); else onFailed?.(); };
  const shown = moving ? src : (stillSrc ?? src);
  /* eslint-disable-next-line @next/next/no-img-element -- a client's logo from any host, sized by CSS */
  const logo = <img ref={img} className={className} src={shown} alt={alt} onError={onError} />;
  return moving ? <picture><source srcSet={stillSrc} media="(prefers-reduced-motion: reduce)" />{logo}</picture> : logo;
}
