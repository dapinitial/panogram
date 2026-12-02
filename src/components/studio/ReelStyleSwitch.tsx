"use client";

import { useMemo } from "react";
import { reelBlocker, STORY_FIRST } from "@/lib/reel/ready";
import { track } from "@/lib/telemetry";
import { Toggle } from "./controls";
import { reelStylePatch, styleSwitchBlocker } from "./reel-style";
import { useEmbedChange } from "./useEmbedChange";
import { useStudio } from "./useStudio";

// The "Reel style" switch (fly.reel.defaultView: the trip's embed plays the reel), its line saying
// what the embed will play, and the live-trip warning. One component in two places: Share, and the
// Fly-by view's Look panel (`from`), where turning it on shows the film on the stage (reel-style.ts).

export default function ReelStyleSwitch({ from }: { from: "look" | "share" }) {
  const route = useStudio((s) => s.draft?.route), reel = useStudio((s) => s.draft?.fly.reel);
  const patchReel = useStudio((s) => s.patchReel);
  // What the embed needs to play a reel (a route that climbs, a story or a real day), and what the switch needs (the route).
  const reelWhy = useMemo(() => (route ? reelBlocker(route, reel) : null), [route, reel]);
  const routeWhy = useMemo(() => (route ? styleSwitchBlocker(route, reel) : null), [route, reel]);
  const restyling = useEmbedChange();
  if (!route) return null;

  // The switch shows the stored setting, so a setting the reel cannot honour right now can still be turned off.
  const on = reel?.defaultView === "reel";
  const hint = `st-reel-style-hint-${from}`;
  const line = !reelWhy ? (on && reel?.camera === "flyby" ? "The embed plays the fly-by's flight with the reel's overlay, full screen." : "The embed plays this trip as a reel, full screen.")
    // On without a story: the story prompt is over the film on the stage, in either view.
    : on && reelWhy === STORY_FIRST ? "On, but the embed plays the fly-by until the reel has a story: choose the kind of day over the film."
    : on ? `On, but this trip can't play a reel right now, so the embed plays the fly-by: ${reelWhy}`
    : routeWhy ?? "Turn it on and choose the kind of day: the embed then plays this trip as a reel, full screen.";
  const set = (v: boolean) => {
    // In Fly-by view the stage changes film (reel-style.ts): whatever was playing stops, as on a change of view.
    const st = useStudio.getState();
    if (st.view === "flyby" && st.playing) st.setPlaying(false);
    patchReel(reelStylePatch(v)); track("trip_reel_style", { props: { on: v, from } });
  };

  return (<>
    <Toggle on={on} onChange={set} disabled={!!routeWhy && !on} hint={hint}>Reel style</Toggle>
    <p className="st-hint" id={hint}>{line}</p>
    {restyling && <p className="st-warn" role="alert">{restyling}</p>}
  </>);
}
