"use client";

import type { IntroLevel } from "@/lib/fly-tour";
import { hasRealDay, overnightNote, utcOffsetMin } from "@/lib/reel/clock";
import { LONG_REEL_S } from "@/lib/reel/timeline";
import { REEL_DEFAULTS, type ReelConfig, type ReelStory } from "@/lib/reel/types";
import CameraPills from "./CameraPills";
import { Field, Pills, Stat, Toggle } from "./controls";
import { clock, type ReelInfo } from "./StudioTimeline";
import { useStudio } from "./useStudio";

// Look (Reel view): the reel's settings, saved in the draft's fly.reel. Unset settings show
// the defaults the renderer assumes (REEL_DEFAULTS); nothing is written until the editor
// changes it, and an emptied field is removed rather than saved blank.

const OPENINGS: { id: IntroLevel; label: string }[] = [
  { id: "space", label: "Space" }, { id: "continent", label: "Continent" },
  { id: "country", label: "Country" }, { id: "region", label: "Region" },
  { id: "area", label: "Area" }, { id: "trailhead", label: "Trailhead" },
];
const STORIES: { id: ReelStory | ""; label: string }[] = [{ id: "alpine-start", label: "Alpine start" }, { id: "day", label: "Day" }];
const WEATHER: { id: NonNullable<ReelConfig["weather"]>; label: string }[] = [
  { id: "clear", label: "Clear" }, { id: "snow", label: "Snow" }, { id: "rain", label: "Rain" },
];
const UNITS: { id: NonNullable<ReelConfig["units"]>; label: string }[] = [
  { id: "both", label: "m · ft" }, { id: "metric", label: "Metres" }, { id: "imperial", label: "Feet" },
];
// Every offset in use somewhere, half and three-quarter hours included.
const OFFSETS = [-720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120, -60, 0, 60, 120, 180, 210, 240, 270,
  300, 330, 345, 360, 390, 420, 480, 525, 540, 570, 600, 630, 660, 720, 765, 780, 840];
const utc = (m: number) => `UTC${m < 0 ? "−" : "+"}${Math.floor(Math.abs(m) / 60)}:${String(Math.abs(m) % 60).padStart(2, "0")}`;

/** Which of the two times is missing, or null when both or neither are entered. */
function missingTime(r: ReelConfig): string | null {
  if (r.startClock && !r.summitClock) return "Add the top-out time too. The reel shows a clock only when both times are entered.";
  if (!r.startClock && r.summitClock) return "Add the trailhead time too. The reel shows a clock only when both times are entered.";
  return null;
}

export default function ReelLook({ info }: { info: ReelInfo | null }) {
  const draft = useStudio((s) => s.draft);
  const patchReel = useStudio((s) => s.patchReel);
  if (!draft) return <p className="st-hint">Open a trip to set up its reel.</p>;
  const r = draft.fly.reel ?? {};
  const set = <K extends keyof ReelConfig>(k: K) => (v: ReelConfig[K]) => patchReel({ [k]: v } as Partial<ReelConfig>);
  // An emptied text field unsets its setting instead of saving "".
  const text = (k: "date" | "startClock" | "summitClock" | "kicker") => (e: React.ChangeEvent<HTMLInputElement>) =>
    patchReel({ [k]: e.target.value === "" ? undefined : e.target.value });
  // The same zone the reel uses: the editor's, or the one guess from where the route starts.
  const zoneMin = utcOffsetMin(r, draft.route.flat()[0]?.lng);
  const realDay = hasRealDay(r);
  const missing = missingTime(r), overnight = overnightNote(r);
  const beats = info?.beats.filter((b) => !b.id.startsWith("placeholder-")).length;
  const long = !!info && info.totalS > LONG_REEL_S;

  return (<>
    <div className="st-stats">
      <Stat label="Length" value={info ? clock(info.totalS) : "—"} />
      <Stat label="Beats" value={beats === undefined ? "—" : String(beats)} />
    </div>
    {long && <p className="st-warn">Longer than 90 seconds.</p>}

    <Field label="Opening" group>
      <Pills label="Opening" value={r.opening ?? REEL_DEFAULTS.opening} options={OPENINGS} onChange={set("opening")} />
    </Field>
    <CameraPills />
    {!realDay && (
      <Field label="Story" group>
        <Pills label="Story" value={r.story ?? ""} options={STORIES} onChange={(v) => patchReel({ story: v || undefined })} />
      </Field>
    )}

    <Field label="Date"><input type="date" value={r.date ?? ""} onChange={text("date")} /></Field>
    <div className="st-two">
      <Field label="Trailhead time"><input type="time" value={r.startClock ?? ""} onChange={text("startClock")} /></Field>
      <Field label="Top-out time"><input type="time" value={r.summitClock ?? ""} onChange={text("summitClock")} /></Field>
    </div>
    {missing && <p className="st-warn">{missing}</p>}
    {overnight && <p className="st-hint">{overnight}</p>}
    {r.date && !r.startClock && !r.summitClock && <p className="st-hint">With the date, enter both times to light the reel by the real sun.</p>}
    <Field label="Time zone of the mountain">
      <select className="st-select" value={zoneMin} onChange={(e) => patchReel({ utcOffsetMin: Number(e.target.value) })}>
        {OFFSETS.map((m) => <option key={m} value={m}>{utc(m)}</option>)}
      </select>
    </Field>
    {r.utcOffsetMin === undefined && (
      <p className="st-hint">A guess from where the route starts, in whole hours. It does not know about daylight saving or borders, so check it: it places the sun with the date.</p>
    )}

    <Field label="Weather" group>
      <Pills label="Weather" value={r.weather ?? REEL_DEFAULTS.weather} options={WEATHER} onChange={set("weather")} />
    </Field>
    <Field label="Units" group>
      <Pills label="Units" value={r.units ?? REEL_DEFAULTS.units} options={UNITS} onChange={set("units")} />
    </Field>

    <Toggle on={r.headlamps ?? REEL_DEFAULTS.headlamps} onChange={set("headlamps")}>Headlamps</Toggle>
    <Toggle on={r.autoBeats ?? REEL_DEFAULTS.autoBeats} onChange={set("autoBeats")}>Automatic captions</Toggle>
    <Toggle on={r.summitMoment ?? REEL_DEFAULTS.summitMoment} onChange={set("summitMoment")}>Summit moment</Toggle>
    <Toggle on={r.confetti ?? REEL_DEFAULTS.confetti} onChange={set("confetti")}>Confetti</Toggle>
    <p className="st-hint">Slope is the average grade of the recorded track over 120 m. It is not a measure of the terrain beside it.</p>

    <Field label="Kicker text">
      <input value={r.kicker ?? ""} maxLength={48} placeholder="Above the title, e.g. the guide's name" onChange={text("kicker")} />
    </Field>
  </>);
}
