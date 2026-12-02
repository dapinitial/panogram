"use client";

import type { IntroLevel, LightPreset } from "@/lib/fly-tour";
import { Field, Pills, Toggle } from "./controls";
import { useStudio } from "./useStudio";

// Look (Fly-by view): the fly-by's five settings, exactly as the old Studio had them,
// with the same defaults the fly-by engine assumes when a setting is unset.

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
  const fly = useStudio((s) => s.draft?.fly);
  const patchFly = useStudio((s) => s.patchFly);
  if (!fly) return <p className="st-hint">Open a trip to set up its fly-by.</p>;
  const pitch = fly.pitch ?? 62;
  const sweep = fly.sunSweep !== false;

  return (<>
    <Field label="Opening altitude" group>
      <Pills label="Opening altitude" value={fly.intro ?? "space"} options={INTROS} onChange={(intro) => patchFly({ intro })} />
    </Field>
    <Field label={`Camera tilt · ${pitch}°`}>
      <input type="range" className="st-range" min={45} max={78} value={pitch} onChange={(e) => patchFly({ pitch: Number(e.target.value) })} />
    </Field>
    <Field label="Pace" group>
      <Pills label="Pace" value={fly.pace ?? 1} options={PACES} onChange={(pace) => patchFly({ pace })} />
    </Field>
    <Field label={`Light mood ${sweep ? "(at takeoff)" : ""}`} group>
      <Pills label="Light mood" value={fly.lightPreset ?? "dawn"} options={LIGHTS} onChange={(lightPreset) => patchFly({ lightPreset })} />
    </Field>
    <Toggle on={sweep} onChange={(sunSweep) => patchFly({ sunSweep })}>Sun sweeps dawn→dusk</Toggle>
  </>);
}
