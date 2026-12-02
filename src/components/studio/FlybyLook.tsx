"use client";

import type { IntroLevel, LightPreset } from "@/lib/fly-tour";
import CameraPills from "./CameraPills";
import { Field, Pills, Toggle } from "./controls";
import ReelStyleSwitch from "./ReelStyleSwitch";
import { embedPlaysReel } from "./reel-style";
import { useStudio } from "./useStudio";

// Look (Fly-by view): "Reel style" first (the stage then shows the film the embed plays, reel-style.ts),
// then the fly-by's five settings, exactly as the old Studio had them, with the same defaults the fly-by
// engine assumes when a setting is unset. While the embed plays the reel (Reel style on, a route it can film, a story),
// only the angle applies (the Fly-by camera's); otherwise the embed plays the fly-by, so its settings show.

const INTROS: { id: IntroLevel; label: string }[] = [
  { id: "space", label: "Space" }, { id: "continent", label: "Continent" },
  { id: "country", label: "Country" }, { id: "region", label: "Region" },
  { id: "area", label: "Area" }, { id: "trailhead", label: "Trailhead" },
];
const LIGHTS: { id: LightPreset; label: string }[] = [
  { id: "dawn", label: "Dawn" }, { id: "day", label: "Day" }, { id: "dusk", label: "Dusk" }, { id: "night", label: "Night" },
];
const PACES: { id: number; label: string }[] = [
  { id: 0.7, label: "Relaxed" }, { id: 1, label: "Cinematic" }, { id: 1.5, label: "Brisk" },
];

export default function FlybyLook() {
  const draft = useStudio((s) => s.draft), fly = draft?.fly;
  const patchFly = useStudio((s) => s.patchFly);
  if (!draft || !fly) return <p className="st-hint">Open a trip to set up its fly-by.</p>;
  const pitch = fly.pitch ?? 62;
  const sweep = fly.sunSweep !== false;
  const reelStyle = embedPlaysReel(draft);
  const tilt = (
    <Field label={`Camera tilt · ${pitch}°`}>
      <input type="range" className="st-range" min={45} max={78} value={pitch} onChange={(e) => patchFly({ pitch: Number(e.target.value) })} />
    </Field>
  );
  if (reelStyle) return (<>
    <ReelStyleSwitch from="look" />
    <CameraPills />
    <p className="st-hint">Reel style is on: the film&apos;s light comes from its story, its pace from its beats. The bird&apos;s-eye angle still applies.</p>
    {tilt}
  </>);

  return (<>
    <ReelStyleSwitch from="look" />
    <Field label="Opening altitude" group>
      <Pills label="Opening altitude" value={fly.intro ?? "space"} options={INTROS} onChange={(intro) => patchFly({ intro })} />
    </Field>
    {tilt}
    <Field label="Pace" group>
      <Pills label="Pace" value={fly.pace ?? 1} options={PACES} onChange={(pace) => patchFly({ pace })} />
    </Field>
    <Field label={`Light mood ${sweep ? "(at takeoff)" : ""}`} group>
      <Pills label="Light mood" value={fly.lightPreset ?? "dawn"} options={LIGHTS} onChange={(lightPreset) => patchFly({ lightPreset })} />
    </Field>
    <Toggle on={sweep} onChange={(sunSweep) => patchFly({ sunSweep })}>Sun sweeps dawn→dusk</Toggle>
  </>);
}
