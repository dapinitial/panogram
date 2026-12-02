// The Studio's alert stack (unsaved changes, a route to replace, an error, a live embed's change) floats
// under the top bar. On an upright phone the reel's stage starts there too, so the alerts would cover the
// film's top (the HUD's place line). This ref keeps the stack's height in `--st-alerts-h` on the Studio's
// root while it shows, and globals.css starts the phone's reel stage below it.

/** A ref callback for `.st-alerts` (a stable module function, so React attaches it once per mount). */
export function alertsHeightRef(el: HTMLDivElement | null): (() => void) | undefined {
  const root = el?.parentElement;
  if (!el || !root) return;
  const set = () => root.style.setProperty("--st-alerts-h", `${el.offsetHeight}px`);
  const seen = new ResizeObserver(set);
  seen.observe(el);
  set();
  return () => { seen.disconnect(); root.style.removeProperty("--st-alerts-h"); };
}
