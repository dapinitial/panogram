"use client";

import { useRef, useState } from "react";
import { ROUTE_COLORS } from "@/lib/db";
import { Field, Stat } from "./controls";
import { hasRoute, useStudio } from "./useStudio";
import { useStudioActions } from "./useStudioActions";

// Route: upload or replace the GPX/GeoJSON, its figures, and the trip's title, region and line colour.

const km = (m: number) => (m / 1000).toFixed(1);

export default function RouteSection() {
  const draft = useStudio((s) => s.draft);
  const patch = useStudio((s) => s.patch);
  const { importFile } = useStudioActions();
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setImporting(true); await importFile(file); setImporting(false);
  }

  const routed = hasRoute(draft);
  return (<>
    {draft && routed && (
      <div className="st-stats">
        <Stat label="Distance" value={km(draft.distanceM)} unit="km" />
        <Stat label="Climb" value={`+${Math.round(draft.gainM)}`} unit="m" />
        {draft.summitM != null && <Stat label="Summit" value={draft.summitM.toLocaleString()} unit="m" />}
      </div>
    )}
    <button type="button" className={"st-btn" + (routed ? "" : " is-primary")} disabled={importing} onClick={() => fileRef.current?.click()}>
      {importing ? "Importing…" : routed ? "Replace route" : "Upload GPX / GeoJSON"}
    </button>
    {routed && !!draft?.markers.length && <p className="st-hint">Replacing the route keeps your markers.</p>}
    <input ref={fileRef} type="file" hidden accept=".gpx,.geojson,.json,application/gpx+xml,application/geo+json"
      onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />

    {draft && (<>
      <Field label="Title">
        <input value={draft.title} maxLength={120} placeholder="Pico de Orizaba — Cumbre" onChange={(e) => patch({ title: e.target.value })} />
      </Field>
      <Field label="Region">
        <input value={draft.region} maxLength={120} placeholder="Citlaltépetl · Mexico" onChange={(e) => patch({ region: e.target.value })} />
      </Field>
      <Field label="Line colour" group>
        <div className="st-swatches" role="radiogroup" aria-label="Line colour">
          {ROUTE_COLORS.map((c, i) => (
            <button key={c} type="button" role="radio" aria-checked={draft.color === c} className={draft.color === c ? "is-on" : ""}
              style={{ background: c }} onClick={() => patch({ color: c })} aria-label={`Colour ${i + 1}`} />
          ))}
        </div>
      </Field>
    </>)}
  </>);
}
