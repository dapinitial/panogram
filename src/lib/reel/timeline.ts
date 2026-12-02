// The reel as a pure function of time: everything is worked out once in buildTimeline,
// and frame(t) only looks things up, so it is cheap every animation frame and scrubbing
// to any instant shows exactly what playing to it would.
import type { TripMarker } from "../db";
import { INTRO_ZOOM } from "../fly-tour";
import { distanceM } from "../geo";
import { sunPosition } from "../sun";
import { buildBeats, ON_ROUTE_M, type Beat } from "./beats";
import { climbPose, heroPose, mixPose, openingPose } from "./camera";
import { FLYBY, flybyCamera } from "./camera-flyby";
import { clockLabel, hasRealDay, instantAt } from "./clock";
import { CARD_FADE_S, cardAt, scheduleCards } from "./cards";
import { todForStory, todFromSunAltitude } from "./sky";
import { pointAt, slopeDegAt, type Track, type TrackPoint } from "./track";
import { REEL_DEFAULTS, type ReelConfig, type ReelFrame, type Timeline } from "./types";

export const TIMING = { title: 3, descent: 3, climb: 40, outro: 6, summit: 4, photoHold: 1.6, opening: { space: 4, continent: 3, country: 2, region: 1, area: 0, trailhead: 0 } } as const;
/** Past this many seconds the Studio warns that the reel is long. */
export const LONG_REEL_S = 90;

// Windows in route progress, from the spike. A caption fades in by time once its place is reached
// (about the spike's 0.008 of progress): progress stops at the top, so one there would never show.
const CAP_HOLD = 0.075, CAP_IN_S = 0.3, CAP_OUT = 0.012;
// Headlamps: rope teams a fixed walk (metres) ahead of the head, in twos and threes.
const LAMPS = [70, 96, 215, 242, 268, 430, 458, 650, 676, 910];

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a * (1 - t) + b * t; // exact at t = 0 and t = 1
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const DEG = 180 / Math.PI;
const angDelta = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

/** The first progress at which tod reaches 0.5 (first light), or null if it never does. */
function firstLight(tod: (p: number) => number): number | null {
  const N = 200;
  for (let i = 1; i <= N; i++) {
    if (tod(i / N) < 0.5) continue;
    let lo = (i - 1) / N, hi = i / N;
    for (let k = 0; k < 20; k++) { const mid = (lo + hi) / 2; if (tod(mid) < 0.5) lo = mid; else hi = mid; }
    return hi;
  }
  return null;
}

/**
 * `flyPitch` is the trip's fly-by angle (`fly.pitch`, the Fly-by view's Look panel), read only by the
 * fly-by camera (config.camera "flyby"); the caller hands it over so the reel never stores a copy.
 */
export function buildTimeline(input: { track: Track; markers: TripMarker[]; config: ReelConfig; flyPitch?: number; placeholderCards?: boolean }): Timeline {
  const { track, markers, config } = input;
  const total = track.totalM;

  // ── Light: the real sun when the day is known, otherwise the chosen story (day when none was chosen).
  // The zone is guessed once, from where the route starts (clock.ts), so the sun never jumps an hour
  // mid-reel; the sun's position still follows the head.
  const realDay = hasRealDay(config), startLng = track.points[0].lng;
  const sunAt = (p: number, at: TrackPoint) => {
    const s = sunPosition(instantAt(config, p, startLng)!, at.lat, at.lng);
    return { altDeg: s.altitude * DEG, azDeg: s.azimuth * DEG };
  };
  const climbTod = (p: number) => realDay ? todFromSunAltitude(sunAt(p, pointAt(track, p * total)).altDeg) : todForStory(config.story ?? "day", p);
  const todStart = climbTod(0), todTop = climbTod(1);
  const nightStart = todStart < 0.5;
  const lampsOn = nightStart && (config.headlamps ?? REEL_DEFAULTS.headlamps);

  // ── Beats, and which photos belong to the summit moment instead of the climb.
  let beats: Beat[] = buildBeats(track, markers, config, { nightStart, firstLightP: nightStart ? firstLight(climbTod) : null });
  if (input.placeholderCards && !markers.some((m) => m.photos?.length)) {
    // Studio only: show where photos would go. Empty photos, no hold.
    const empty = (p: number, n: number): Beat => ({ id: `placeholder-photo-${n}`, kind: "photo", p, text: "Your photo here", auto: true, photos: [] });
    beats = [...beats, empty(0.3, 1), empty(0.62, 2)].sort((a, b) => a.p - b.p);
  }
  // A traverse ends somewhere other than its top, so it has no summit moment.
  const summitOn = (config.summitMoment ?? REEL_DEFAULTS.summitMoment) && (config.span ?? REEL_DEFAULTS.span) !== "full";
  const top = track.points.reduce((a, b) => (b.eleM > a.eleM ? b : a));
  const atSummit = (b: Beat) => {
    const m = b.markerIndex === undefined ? undefined : markers[b.markerIndex];
    return summitOn && !!m && m.poiType === "summit" && distanceM(m.lat, m.lng, top.lat, top.lng) <= ON_ROUTE_M;
  };
  const summitPhotos = beats.filter((b) => b.kind === "photo" && atSummit(b)).flatMap((b) => b.photos ?? []);
  const cardBeats = beats.filter((b) => b.kind === "photo" && !atSummit(b));

  // ── Time: phases, and the climb's pace with the holds its photo cards need.
  const { pacing, cards } = scheduleCards(TIMING.climb, cardBeats.map((b) => ({ p: b.p, photos: b.photos ?? [], unverified: b.unverified })), TIMING.photoHold);
  const level = config.opening ?? REEL_DEFAULTS.opening;
  const openS = TIMING.opening[level] ?? 0;
  const titleAt = openS, descentAt = titleAt + TIMING.title, climbAt = descentAt + TIMING.descent;
  const summitAt = climbAt + pacing.climbS;
  // The fly-by camera's circle round the top needs the fly-by's own time to read as slow.
  const fly = config.camera === "flyby" ? flybyCamera(track, input.flyPitch) : null;
  const summitS = summitOn ? Math.max(fly ? FLYBY.summitS : TIMING.summit, TIMING.photoHold * summitPhotos.length) : 0;
  const outroAt = summitAt + summitS, totalS = outroAt + TIMING.outro;

  const timed = beats.map((b) => ({ ...b, t: climbAt + pacing.timeOf(b.kind === "landmark" ? 0.8 : b.p) }));
  const phases = [
    ...(openS > 0 ? [{ t: 0, label: "Opening" }] : []),
    { t: titleAt, label: "Title" }, { t: climbAt, label: "Climb" },
    ...(summitOn ? [{ t: summitAt, label: "Summit" }] : []),
    { t: outroAt, label: !realDay && config.story === "alpine-start" ? "Sunrise" : "Ending" }, // a sunrise only where the story has one
  ];

  const hero = heroPose(track);
  const sunEnds = realDay ? { top: sunAt(1, pointAt(track, total)).azDeg, start: sunAt(0, track.points[0]).azDeg } : null;
  // The camera: the reel's own (low, close behind the head), or the fly-by's (camera-flyby.ts).
  const climbCam = (p: number) => (fly ? fly.climb(p) : climbPose(track, p));
  const summitPose = (u: number) => {
    if (fly) return fly.summit(u, summitS > 0 ? FLYBY.settleS / summitS : 0);
    const c = climbPose(track, 1); return { ...c, bearing: c.bearing + 90 * ease(u) };
  };

  function frame(tIn: number): ReelFrame {
    const t = Number.isFinite(tIn) ? clamp(tIn, 0, totalS) : 0, tau = t - climbAt; // NaN or ±Infinity: the first frame
    let phase: ReelFrame["phase"], p = 1, shown = 1, tod = 1, titleOpacity = 0, hudOpacity = 0, lampK = 0;
    let camera = hero, summit: ReelFrame["summit"] = null, descentU = 0;
    if (t < titleAt) {
      phase = "opening"; camera = openingPose(hero, INTRO_ZOOM[level] ?? INTRO_ZOOM.space, ease(t / openS));
      titleOpacity = clamp(1 - (titleAt - t)); // the title fades in over the opening's last second
    } else if (t < descentAt) {
      phase = "title"; titleOpacity = 1;
    } else if (t < climbAt) {
      const u = (descentU = ease((t - descentAt) / TIMING.descent));
      phase = "descent"; p = 0; shown = 1 - u; tod = lerp(1, todStart, u); camera = mixPose(hero, climbCam(0), u);
      titleOpacity = clamp(1 - u * 2); hudOpacity = clamp(u * 2 - 1); lampK = u;
    } else if (t < summitAt) {
      phase = "climb"; p = shown = pacing.progressAt(tau); tod = climbTod(p); camera = climbCam(p); hudOpacity = 1; lampK = 1;
    } else if (t < outroAt) {
      const ts = t - summitAt;
      phase = "summit"; tod = todTop; camera = summitPose(ts / summitS); hudOpacity = 1;
      summit = { pulse: clamp(ts), lampsArrived: lampsOn ? Math.min(LAMPS.length, Math.floor((ts / 3) * LAMPS.length)) : 0 };
    } else {
      const u = ease((t - outroAt) / TIMING.outro);
      phase = "outro"; tod = lerp(todTop, 1, u); camera = mixPose(summitOn ? summitPose(1) : climbCam(1), hero, u);
      titleOpacity = clamp(u * 2 - 1); hudOpacity = clamp(1 - u * 2);
    }

    const d = p * total, head = pointAt(track, d);
    // In the descent the head is at the start while the light still belongs to the title (the top's
    // instant), so the sun swings from the top's azimuth to the start's, the short way round.
    const sunAzimuthDeg = !sunEnds ? null : phase === "descent" ? sunEnds.top + angDelta(sunEnds.top, sunEnds.start) * descentU : sunAt(p, head).azDeg;

    // Lamps fade as the light comes; each party drifts and twinkles a little.
    const night = clamp(1 - (tod - 0.45) / 0.4) * lampK;
    const lamps = !lampsOn || night <= 0 ? [] : LAMPS.filter((off) => d + off < total).map((off, i) => {
      const q = pointAt(track, d + off + Math.sin(t * 0.9 + i * 1.7) * 6);
      return { lng: q.lng, lat: q.lat, strength: night * (0.78 + 0.22 * Math.sin(t * 5.3 + i * 2.1)) };
    });

    const labels: ReelFrame["labels"] = [];
    for (const b of beats) {
      const o = b.kind === "landmark" ? clamp((p - 0.8) / 0.1)
        : b.kind === "label" || b.kind === "milestone" ? clamp(Math.min((p - (b.p - 0.2)) / 0.08, (b.p + 0.04 - p) / 0.03)) : 0;
      if (o * hudOpacity > 0) labels.push({ beatId: b.id, opacity: o * hudOpacity });
    }

    const cap = timed.filter((b) => b.kind === "caption" && p >= b.p && p < b.p + CAP_HOLD).pop();
    const capK = cap ? clamp(Math.min((t - cap.t) / CAP_IN_S, (cap.p + CAP_HOLD - p) / CAP_OUT)) * hudOpacity : 0;

    return {
      phase, progress: shown, head, tod, sunAzimuthDeg, camera, lamps, titleOpacity, hudOpacity,
      hud: { eleM: head.eleM, gainedM: Math.max(0, head.eleM - track.startEleM), walkedM: d, slopeDeg: slopeDegAt(track, d, 120), clock: clockLabel(config, p) },
      labels, caption: cap && capK > 0 ? { text: cap.text, opacity: capK, ...(cap.unverified ? { unverified: true } : {}) } : null,
      card: phase === "summit" && summitPhotos.length ? summitCard(t - summitAt) : climbCard(p, tau, hudOpacity), summit,
    };
  }

  function summitCard(ts: number): ReelFrame["card"] {
    const opacity = clamp(Math.min(ts, summitS - ts) / CARD_FADE_S);
    return { photos: summitPhotos, index: Math.min(summitPhotos.length - 1, Math.floor(ts / TIMING.photoHold)), opacity };
  }

  /** At most one card, scheduled in cards.ts; hidden with the HUD. */
  function climbCard(p: number, tau: number, hud: number): ReelFrame["card"] {
    const c = cardAt(cards, p, tau, TIMING.photoHold);
    return c && c.opacity * hud > 0 ? { ...c, opacity: c.opacity * hud } : null;
  }

  return { totalS, beats: timed, phases, frame };
}
