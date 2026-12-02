"use client";

// MOCKUP — THROWAWAY. A look at the proposed Studio layout (see
// docs/superpowers/specs/2026-12-02-studio-reel-mode-design.md): a full-bleed
// backdrop, floating glass panels, an icon rail, one inspector and a timeline.
// Only play, scrub, the beat ticks and weather are wired, through the spike
// player's `window.__climb` handle. Nothing here saves anything. Dev-only.

import { useEffect, useRef, useState } from "react";
import ClimbReel from "./ClimbReel";

type Wx = "clear" | "snow" | "rain";
type Beat = { t: number; kind: "milestone" | "caption" | "photo"; label: string };
type ReelHandle = {
  total: number;
  seek(t: number): void; play(): void; pause(): void;
  t(): number; playing(): boolean; setWx(w: Wx): void;
  beats: Beat[]; phases: { t: number; label: string }[];
};

const LOGO = "/lab/kaf-logo-white.png";
const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";
// A still satellite picture of the mountain, behind everything.
const BACKDROP = TOKEN
  ? `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/static/-97.268,19.03,10.6,25,55/1280x800@2x?access_token=${TOKEN}`
  : "";

type SectionId = "trips" | "route" | "look" | "markers" | "share" | "team";
const SECTIONS: { id: SectionId; label: string; icon: string }[] = [
  { id: "trips", label: "Trips", icon: "M4 7l8-4 8 4-8 4-8-4z M4 12l8 4 8-4 M4 17l8 4 8-4" },
  { id: "route", label: "Route", icon: "M5 19c5 0 3-7 7-7s2-7 7-7 M5 19h.01 M19 5h.01" },
  { id: "look", label: "Look", icon: "M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z" },
  { id: "markers", label: "Markers", icon: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" },
  { id: "share", label: "Share", icon: "M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" },
  { id: "team", label: "Team", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20a6.5 6.5 0 0 1 13 0 M16 4.6a3.5 3.5 0 0 1 0 6.3 M18 14.3a6.5 6.5 0 0 1 3.5 5.7" },
];

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function Pills<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="sm-pills" role="radiogroup">
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={value === o.id} className={value === o.id ? "is-on" : ""} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <button className={"sm-toggle" + (on ? " is-on" : "")} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span>{children}</span><i aria-hidden="true" />
    </button>
  );
}

function Stat({ label, value, unit, chip }: { label: string; value: string; unit?: string; chip?: string }) {
  return (
    <div className="sm-stat">
      <span>{label}</span>
      <b>{value}{unit && <small>{unit}</small>}</b>
      {chip && <i>{chip}</i>}
    </div>
  );
}

export default function StudioMock() {
  const [reel, setReel] = useState<ReelHandle | null>(null);
  const [section, setSection] = useState<SectionId | null>("look");
  const [playing, setPlaying] = useState(true);
  const [quiet, setQuiet] = useState(false);
  const [wx, setWx] = useState<Wx>("clear");
  const [story, setStory] = useState<"alpine" | "day">("alpine");
  const [units, setUnits] = useState<"both" | "ft" | "m">("both");
  const [lamps, setLamps] = useState(true);
  const [autoCaps, setAutoCaps] = useState(true);

  const head = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  // Wait for the player's handle, then follow its clock without re-rendering.
  useEffect(() => {
    let raf = 0, wasPlaying = true, handle: ReelHandle | null = null;
    const tick = () => {
      if (!handle) {
        handle = (window as unknown as { __climb?: ReelHandle }).__climb ?? null;
        if (handle?.beats) setReel(handle); else handle = null;
      } else {
        const t = handle.t(), pct = `${(t / handle.total) * 100}%`;
        if (head.current) head.current.style.left = pct;
        if (done.current) done.current.style.width = pct;
        if (time.current) time.current.textContent = clock(t);
        const now = handle.playing();
        if (now !== wasPlaying) { wasPlaying = now; setPlaying(now); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Panels step back while the reel plays and the pointer rests.
  useEffect(() => {
    let timer = 0;
    const wake = () => { setQuiet(false); window.clearTimeout(timer); timer = window.setTimeout(() => setQuiet(true), 2600); };
    wake();
    window.addEventListener("pointermove", wake);
    window.addEventListener("keydown", wake);
    return () => { window.clearTimeout(timer); window.removeEventListener("pointermove", wake); window.removeEventListener("keydown", wake); };
  }, []);

  const scrubTo = (clientX: number) => {
    if (!reel || !track.current) return;
    const r = track.current.getBoundingClientRect();
    reel.seek(clamp((clientX - r.left) / r.width, 0, 1) * reel.total);
  };
  const toggle = () => { if (reel) { if (reel.playing()) reel.pause(); else reel.play(); } };
  const pickWx = (w: Wx) => { setWx(w); reel?.setWx(w); };
  const at = (t: number) => ({ left: `${(t / (reel?.total || 1)) * 100}%` });

  const beats = reel?.beats ?? [];
  const captions = beats.filter((b) => b.kind === "caption");

  return (
    <div className={"sm" + (playing && quiet ? " is-quiet" : "")}>
      <div className="sm-backdrop" style={BACKDROP ? { backgroundImage: `url(${BACKDROP})` } : undefined} />

      <ClimbReel shell brand={LOGO} />

      <header className="sm-top sm-glass">
        <div className="sm-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO} alt="Kaf Adventures" />
          <span>Studio</span>
        </div>
        <button className="sm-trip">Pico de Orizaba <i>Draft</i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
        <div className="sm-seg" role="tablist" aria-label="View">
          <button role="tab" aria-selected="false">Fly-by</button>
          <button role="tab" aria-selected="true" className="is-on">Reel</button>
        </div>
        <div className="sm-top-right">
          <span className="sm-meta">{clock(reel?.total ?? 52)} · 9:16</span>
          <button className="sm-save">Save<i aria-hidden="true" /></button>
        </div>
      </header>

      <nav className="sm-rail sm-glass" aria-label="Sections">
        {SECTIONS.map((s) => (
          <button key={s.id} className={section === s.id ? "is-on" : ""} aria-label={s.label} title={s.label}
            onClick={() => setSection(section === s.id ? null : s.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={s.icon} /></svg>
          </button>
        ))}
      </nav>

      {section && (
        <aside className="sm-inspector sm-glass" aria-label={SECTIONS.find((s) => s.id === section)?.label}>
          <div className="sm-ins-head">
            <h2>{SECTIONS.find((s) => s.id === section)?.label}</h2>
            <button aria-label="Close panel" onClick={() => setSection(null)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12 M18 6L6 18" /></svg></button>
          </div>

          {section === "look" && (<>
            <div className="sm-stats">
              <Stat label="Length" value={clock(reel?.total ?? 52)} chip="Fits Instagram" />
              <Stat label="Beats" value={String(beats.length)} chip={`${captions.length} captions`} />
            </div>
            <label className="sm-field"><span>Story</span>
              <Pills value={story} onChange={setStory} options={[{ id: "alpine", label: "Alpine start" }, { id: "day", label: "Day" }]} />
            </label>
            <div className="sm-two">
              <label className="sm-field"><span>Trailhead</span><input type="time" defaultValue="01:00" /></label>
              <label className="sm-field"><span>Summit</span><input type="time" defaultValue="07:05" /></label>
            </div>
            <label className="sm-field"><span>Weather</span>
              <Pills value={wx} onChange={pickWx} options={[{ id: "clear", label: "Clear" }, { id: "snow", label: "Snow" }, { id: "rain", label: "Rain" }]} />
            </label>
            <label className="sm-field"><span>Units</span>
              <Pills value={units} onChange={setUnits} options={[{ id: "both", label: "ft + m" }, { id: "ft", label: "ft" }, { id: "m", label: "m" }]} />
            </label>
            <Toggle on={lamps} onChange={setLamps}>Headlamps</Toggle>
            <Toggle on={autoCaps} onChange={setAutoCaps}>Automatic captions</Toggle>
          </>)}

          {section === "markers" && (<>
            <div className="sm-drop">
              <b>Drop a group&apos;s photos here</b>
              <span>Each one lands on the route where it was taken.</span>
            </div>
            <ul className="sm-beats">
              {beats.map((b, i) => (
                <li key={i}>
                  <button onClick={() => reel?.seek(b.t + 0.6)}>
                    <i className={"sm-glyph is-" + b.kind} aria-hidden="true" />
                    <span>{b.label}</span>
                    <time>{clock(b.t)}</time>
                  </button>
                </li>
              ))}
            </ul>
            <div className="sm-field"><span>Add a marker</span>
              <div className="sm-types">
                {["Water", "Camp", "Toilet", "Start of climb", "Summit register", "Summit"].map((t) => <button key={t}>{t}</button>)}
                <button className="is-unverified" title="Shown as unverified until confirmed">Emergency meetup</button>
                <button className="is-unverified" title="Shown as unverified until confirmed">Rappel station</button>
              </div>
            </div>
          </>)}

          {section === "route" && (<>
            <div className="sm-stats">
              <Stat label="Summit" value="18,337" unit="ft" />
              <Stat label="Climb" value="+7,156" unit="ft" />
              <Stat label="Distance" value="6.3" unit="mi" chip="One way" />
            </div>
            <label className="sm-field"><span>Title</span><input defaultValue="Pico de Orizaba" /></label>
            <label className="sm-field"><span>Region</span><input defaultValue="Citlaltépetl · Mexico" /></label>
            <div className="sm-field"><span>Route colour</span>
              <div className="sm-swatches">{["#c8ff5c", "#57eaff", "#ffb347", "#ff6b8b", "#ffffff"].map((c, i) => <button key={c} className={i === 0 ? "is-on" : ""} style={{ background: c }} aria-label={c} />)}</div>
            </div>
            <button className="sm-btn">Replace the GPX file</button>
          </>)}

          {section === "share" && (<>
            <div className="sm-stats"><Stat label="Status" value="Draft" chip="Not public yet" /></div>
            <button className="sm-btn is-primary">Publish</button>
            <label className="sm-field"><span>Share link (example)</span><input readOnly value="kaf.panogram.app/r/k7pQ2mN9aT" /></label>
            <div className="sm-two"><button className="sm-btn">Copy link</button><button className="sm-btn">Embed code</button></div>
            <div className="sm-field"><span>Video for download</span>
              <div className="sm-meter"><i style={{ width: "52%" }} /></div>
              <small>23.5 MB of 45 MB</small>
            </div>
            <button className="sm-btn">Attach a video</button>
          </>)}

          {section === "trips" && (<>
            <ul className="sm-beats">
              <li><button><i className="sm-glyph is-caption" aria-hidden="true" /><span>Pico de Orizaba</span><time>Draft</time></button></li>
            </ul>
            <button className="sm-btn is-primary">New trip</button>
            <button className="sm-btn">Duplicate for a group</button>
          </>)}

          {section === "team" && (<>
            <ul className="sm-beats"><li><button><i className="sm-glyph is-caption" aria-hidden="true" /><span>You</span><time>Owner</time></button></li></ul>
            <label className="sm-field"><span>Invite an editor</span><input type="email" placeholder="name@example.com" /></label>
            <button className="sm-btn">Send invite</button>
          </>)}

          <p className="sm-note">Mockup. Play, scrub, the beat list and weather are live; the rest is for show and saves nothing.</p>
        </aside>
      )}

      <footer className="sm-timeline sm-glass">
        <button className="sm-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M8 5v14 M16 5v14" /> : <path d="M8 5l11 7-11 7z" />}</svg>
        </button>
        <div className="sm-time"><span ref={time}>0:00</span><small>{clock(reel?.total ?? 52)}</small></div>
        <div className="sm-lane">
          <div className="sm-caps" aria-hidden="true">
            {captions.map((b, i) => <span key={i} style={at(b.t)}>{b.label.split(" · ")[0]}</span>)}
          </div>
          <div className="sm-track" ref={track} role="slider" tabIndex={0} aria-label="Scrub the reel"
            aria-valuemin={0} aria-valuemax={reel?.total ?? 52} aria-valuenow={0}
            onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); scrubTo(e.clientX); }}
            onPointerMove={(e) => { if (dragging.current) scrubTo(e.clientX); }}
            onPointerUp={() => { dragging.current = false; }}
            onKeyDown={(e) => { if (reel && (e.key === "ArrowLeft" || e.key === "ArrowRight")) reel.seek(clamp(reel.t() + (e.key === "ArrowRight" ? 1 : -1), 0, reel.total)); }}>
            <div className="sm-done" ref={done} />
            {beats.map((b, i) => (
              <button key={i} className={"sm-tick is-" + b.kind} style={at(b.t)} title={b.label} aria-label={`${b.label}, ${clock(b.t)}`}
                onPointerDown={(e) => e.stopPropagation()} onClick={() => reel?.seek(b.t + 0.6)} />
            ))}
            <div className="sm-head" ref={head} />
          </div>
          <div className="sm-phases" aria-hidden="true">
            {(reel?.phases ?? []).map((p) => <span key={p.label} style={at(p.t)}>{p.label}</span>)}
          </div>
        </div>
      </footer>
    </div>
  );
}
