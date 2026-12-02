"use client";

import { useId, useState } from "react";
import { checkLink, linkFor, withPhotoLink } from "@/lib/reel/photo-links";
import { track } from "@/lib/telemetry";
import { useStudio } from "./useStudio";

// A photo's optional link out (lib/reel/photo-links.ts): one "Link" control on each photo in the
// Markers panel, opening one field. Only a full https address is stored; anything else is refused in
// the field and never stored. The film's card then shows "See more ↗" while that photo is on it.

/** The small mark on a thumbnail whose photo has a link. */
export function LinkMark({ url }: { url: string }) {
  const has = useStudio((s) => !!linkFor(s.draft?.fly.reel?.photoLinks, url));
  return has ? <i className="st-thumb-link" title="Has a link">↗</i> : null;
}

export default function PhotoLink({ url, label }: { url: string; label: string }) {
  const stored = useStudio((s) => linkFor(s.draft?.fly.reel?.photoLinks, url));
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null); // what is typed, while the field is open
  const [error, setError] = useState("");
  const errorId = useId();
  const value = text ?? stored ?? "";

  const set = (link: string | undefined) => {
    const st = useStudio.getState();
    st.patchReel({ photoLinks: withPhotoLink(st.draft?.fly.reel?.photoLinks, url, link) });
    track("trip_photo_link", { props: { on: link !== undefined } }); // never the address
  };
  const commit = () => {
    if (text === null || text.trim() === (stored ?? "")) { setText(null); setError(""); return; }
    if (!text.trim()) { setText(null); setError(""); if (stored) set(undefined); return; }
    const r = checkLink(text);
    if ("error" in r) { setError(r.error); return; }
    setText(null); setError("");
    set(r.link);
  };

  return (
    <div className="st-link">
      <button type="button" className="st-link-toggle" aria-expanded={open} aria-label={`Link for ${label}`}
        onClick={() => setOpen((o) => !o)}>{stored ? "Link ↗" : "Link"}</button>
      {open && (
        <div className="st-link-field">
          <label className="st-field">
            <span>Opens when someone taps the photo&apos;s link</span>
            <input type="url" inputMode="url" value={value} placeholder="https://… your album or video" maxLength={600}
              aria-invalid={!!error || undefined} aria-describedby={error ? errorId : undefined} onChange={(e) => { setText(e.target.value); setError(""); }}
              onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} />
          </label>
          {error && <p className="st-warn" id={errorId} role="alert">{error}</p>}
          {stored && <button type="button" className="st-btn" onClick={() => { setText(null); setError(""); set(undefined); }}>Remove</button>}
        </div>
      )}
    </div>
  );
}
