"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { reelBlocker } from "@/lib/reel/ready";
import { track } from "@/lib/telemetry";
import { Toggle } from "./controls";
import { useEmbedChange } from "./useEmbedChange";
import { useStudio } from "./useStudio";

// Share: auto-play and Published (with the unpublish warning), "Reel style" (the same embed plays
// the reel, full frame: lib/reel/embed-view.ts), then the embed URL and <iframe> snippet with Copy.
// The shell keys this panel on `opened`, so "Copied ✓" resets per trip.

const COPY_ERR = "Couldn't copy — select the text and copy it manually.";
// Where the CMS is served, read without an effect; "" on the server.
const noSub = () => () => {};
const useOrigin = () => useSyncExternalStore(noSub, () => window.location.origin, () => "");

export default function ShareSection({ baseUrl }: { baseUrl: string }) {
  const draft = useStudio((s) => s.draft);
  const dirty = useStudio((s) => s.dirty);
  const trips = useStudio((s) => s.trips);
  const { patch, patchReel, setError } = useStudio.getState();
  const [copied, setCopied] = useState<"url" | "snippet" | null>(null);
  // Snippet origin: the configured public site URL, else where the CMS is served.
  const here = useOrigin();
  const origin = baseUrl || here;
  const route = draft?.route, reel = draft?.fly.reel;
  // Reel style needs what the embed needs to play a reel: a route that climbs, and a story or a real day.
  const reelWhy = useMemo(() => (route ? reelBlocker(route, reel) : null), [route, reel]);
  const restyling = useEmbedChange();

  if (!draft) return <p className="st-hint">Open a trip to share it.</p>;

  const wasLive = !!draft.id && !!trips.find((t) => t.id === draft.id)?.published;
  const unpublishing = wasLive && !draft.published;
  // The switch shows the stored setting, so a setting the reel cannot honour right now can still be turned off.
  const reelStyle = reel?.defaultView === "reel";
  const reelLine = !reelWhy ? "The embed plays this trip as a reel, full screen."
    : reelStyle ? `On, but this trip can't play a reel right now, so the embed plays the fly-by: ${reelWhy}` : reelWhy;
  const setReelStyle = (on: boolean) => { patchReel({ defaultView: on ? "reel" : undefined }); track("trip_reel_style", { props: { on } }); };
  const embedUrl = draft.slug ? `${origin}/embed/${draft.slug}` : "";
  const snippet = embedUrl
    ? `<iframe src="${embedUrl}" width="100%" height="540" style="border:0;border-radius:16px" loading="lazy" allow="fullscreen"></iframe>`
    : "";

  function copyText(text: string, which: "url" | "snippet") {
    if (!text) return;
    if (!navigator.clipboard) { setError(COPY_ERR); return; }
    navigator.clipboard.writeText(text)
      .then(() => { setCopied(which); setTimeout(() => setCopied(null), 2000); })
      .catch(() => setError(COPY_ERR));
  }

  return (<>
    <Toggle on={draft.autoplay} onChange={(autoplay) => patch({ autoplay })}>Auto-play on load</Toggle>
    <Toggle on={draft.published} onChange={(published) => patch({ published })}>Published (Live)</Toggle>
    {unpublishing && <p className="st-warn" role="alert">Unpublishing will blank any page that embeds this trip.</p>}
    <Toggle on={reelStyle} onChange={setReelStyle} disabled={!!reelWhy && !reelStyle} hint="st-reel-style-hint">Reel style</Toggle>
    <p className="st-hint" id="st-reel-style-hint">{reelLine}</p>
    {restyling && <p className="st-warn" role="alert">{restyling}</p>}

    {draft.slug ? (
      <div className="st-embed">
        <p className="st-hint">Embed on your site — paste into a Squarespace Code Block or a Shopify custom HTML section:</p>
        <code className="st-snippet">{snippet}</code>
        <div className="st-two">
          <button type="button" className="st-btn" onClick={() => copyText(embedUrl, "url")}>{copied === "url" ? "Copied ✓" : "Copy URL"}</button>
          <button type="button" className="st-btn" onClick={() => copyText(snippet, "snippet")}>{copied === "snippet" ? "Copied ✓" : "Copy snippet"}</button>
        </div>
        <a className="st-btn" href={embedUrl} target="_blank" rel="noopener noreferrer">Open preview ↗</a>
        {!draft.published && <p className="st-hint">Note: the embed only renders once this trip is Published.</p>}
        {dirty && <p className="st-hint">Unsaved changes aren&apos;t on the embed until you save.</p>}
      </div>
    ) : (
      <p className="st-hint">Save the trip to get its embed code.</p>
    )}
  </>);
}
