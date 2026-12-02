"use client";

import { useEffect, useRef, useState } from "react";
import type { TripMarker } from "@/lib/db";
import { track } from "@/lib/telemetry";
import { TRIP_POI, tripPoi, type TripPoiType } from "@/lib/trip-poi";
import { Field } from "./controls";
import MarkerPhotos from "./MarkerPhotos";
import { CAPTION_MAX, storedCaption, useStudio } from "./useStudio";

// One marker in the Markers list: a head (name, type, remove) that selects it, and, while
// selected, its fields: name, type and the one-line caption the reel shows on arrival.
// Safety rail (protocol 9): a safety-critical type is dashed amber, says "unverified", and its
// caption is an "Observation": what someone saw there, never advice.

const TYPES = Object.keys(TRIP_POI) as TripPoiType[];
// Places first, then everything the reel shows as unverified. One list (TRIP_POI) decides both.
const GROUPS = [
  { label: "Places", types: TYPES.filter((k) => !TRIP_POI[k].safetyCritical) },
  { label: "Shown as unverified", types: TYPES.filter((k) => TRIP_POI[k].safetyCritical) },
];
const SHOW_LEFT_UNDER = 15;

type Props = { m: TripMarker; i: number; selected: boolean; offRoute: boolean; onPick: (i: number) => void };

export default function MarkerRow({ m, i, selected, offRoute, onPick }: Props) {
  const { patchMarker, removeMarker, selectMarker } = useStudio.getState();
  const row = useRef<HTMLLIElement>(null);
  const poi = tripPoi(m.poiType);
  const critical = poi.safetyCritical;
  // While the caption field has focus it shows what is typed (spaces and all); the store keeps
  // the trimmed caption. `before` is the stored caption at focus, for one event per real change.
  const [typing, setTyping] = useState<string | null>(null);
  const before = useRef<string | undefined>(undefined);
  const caption = typing ?? m.caption ?? "";
  const left = CAPTION_MAX - caption.length;

  // A marker picked anywhere (this list, a timeline tick) is brought into view in the panel.
  useEffect(() => { if (selected) row.current?.scrollIntoView({ block: "nearest" }); }, [selected]);

  const n = i + 1, name = m.label.trim() || poi.label;
  return (
    <li ref={row} className="st-marker" data-critical={critical} data-selected={selected}>
      <div className="st-marker-head">
        {/* The em below is visual; the button's own name carries "unverified" and "off the route" for a screen reader. */}
        <button type="button" className="st-marker-pick" aria-expanded={selected} onClick={() => (selected ? selectMarker(null) : onPick(i))}
          aria-label={[name, poi.label, critical && "unverified", offRoute && "off the route"].filter(Boolean).join(", ")}>
          <i aria-hidden="true" />
          <b>{name}</b>
          <span>{poi.label}{offRoute && <small className="st-marker-far"> · off route</small>}</span>
        </button>
        {critical && <em className="st-unverified" title="Shown as unverified until confirmed">unverified</em>}
        <button type="button" className="st-x" onClick={() => removeMarker(i)} aria-label={`Remove marker ${n}, ${name}`}>✕</button>
      </div>

      {selected && (
        <div className="st-marker-body">
          <Field label="Name">
            <input value={m.label} onChange={(e) => patchMarker(i, { label: e.target.value })} />
          </Field>
          <Field label="Type">
            <select value={m.poiType in TRIP_POI ? m.poiType : "other"} onChange={(e) => patchMarker(i, { poiType: e.target.value as TripPoiType })}>
              {GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.types.map((k) => <option key={k} value={k}>{TRIP_POI[k].label}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label={critical ? "Observation" : "Caption"}>
            <input value={caption} maxLength={CAPTION_MAX} placeholder={critical ? "What you saw there" : "Shows in the reel on arrival"}
              aria-describedby={critical ? `st-obs-${i}` : undefined}
              onFocus={() => { before.current = m.caption; setTyping(m.caption ?? ""); }}
              onChange={(e) => {
                setTyping(e.target.value);
                // Only a change to what is stored edits the draft: a typed space alone leaves it clean.
                if (storedCaption(e.target.value) !== m.caption) patchMarker(i, { caption: e.target.value });
              }}
              onBlur={() => {
                setTyping(null);
                const now = useStudio.getState().draft?.markers[i]?.caption;
                // Never the words themselves: only that a caption changed, and what kind of marker it is on.
                if (now !== before.current) track("trip_marker_caption", { props: { critical, empty: !now } });
              }} />
          </Field>
          {left < SHOW_LEFT_UNDER && <small className="st-count" aria-live="polite">{left} left</small>}
          {critical && <p className="st-hint" id={`st-obs-${i}`}>What you saw, not advice. It shows as unverified.</p>}
          {offRoute && <p className="st-hint st-offroute">Off the route: appears as a distant landmark near the top</p>}
          <MarkerPhotos i={i} />
        </div>
      )}
    </li>
  );
}
