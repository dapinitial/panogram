"use client";

import type { ReactNode } from "react";

// The inspector's small building blocks, in the Studio's glass style (.st-* in globals.css).

/** One-of-several choice as a row of pills. Values may be strings or numbers. */
export function Pills<T extends string | number>({ value, options, onChange, label }: {
  value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="st-pills" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.id)} type="button" role="radio" aria-checked={value === o.id}
          className={value === o.id ? "is-on" : ""} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

/** An on/off switch with its label. `hint` names the line that explains it (aria-describedby). */
export function Toggle({ on, onChange, children, disabled, hint }: {
  on: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean; hint?: string;
}) {
  return (
    <button type="button" className={"st-toggle" + (on ? " is-on" : "")} role="switch" aria-checked={on} disabled={disabled}
      aria-describedby={hint} onClick={() => onChange(!on)}>
      <span>{children}</span><i aria-hidden="true" />
    </button>
  );
}

/** A labelled figure: "Distance 6.3 km". */
export function Stat({ label, value, unit, chip }: { label: string; value: string; unit?: string; chip?: string }) {
  return (
    <div className="st-stat">
      <span>{label}</span>
      <b>{value}{unit && <small>{unit}</small>}</b>
      {chip && <i>{chip}</i>}
    </div>
  );
}

/** A small caps label over its control. A <label> when it wraps one input, a <div> for groups. */
export function Field({ label, children, group }: { label: ReactNode; children: ReactNode; group?: boolean }) {
  const Tag = group ? "div" : "label";
  return <Tag className="st-field"><span>{label}</span>{children}</Tag>;
}
