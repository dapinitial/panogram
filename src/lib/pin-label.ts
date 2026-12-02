// The words on a plotted map pin (the Studio's fly-by, the public embed, the /plot maps).
// Safety rail (protocol 9): a safety-critical pin always says "unverified", in the page itself
// (not CSS-generated, so it is read aloud and copied), in its tooltip, and as its own line under
// the name, centred on the pin: the narrowest, most central part, so the last to be cut by an edge.
// Pure DOM, no map library: each map builder calls fillPinLabel on the elements it already makes.

export const UNVERIFIED = "unverified";

/** The text parts of a pin: its name, the mark line (null when not safety-critical) and its tooltip. */
export function pinLabelParts(name: string, critical: boolean): { name: string; mark: string | null; title: string } {
  return critical ? { name, mark: UNVERIFIED, title: `${name} · ${UNVERIFIED}` } : { name, mark: null, title: name };
}

/** Fill a pin's label (textContent only: names are user input) and set the pin's tooltip. */
export function fillPinLabel(pin: HTMLElement, label: HTMLElement, name: string, critical: boolean): void {
  const parts = pinLabelParts(name, critical);
  pin.title = parts.title;
  label.textContent = parts.name;
  if (parts.mark) {
    const mark = document.createElement("span");
    mark.className = "plot-pin-mark";
    mark.textContent = parts.mark;
    label.append(mark);
  }
}
