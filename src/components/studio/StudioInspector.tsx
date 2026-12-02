"use client";

import FlybyLook from "./FlybyLook";
import MarkersSection from "./MarkersSection";
import RouteSection from "./RouteSection";
import ReelLook from "./ReelLook";
import ShareSection from "./ShareSection";
import { SECTIONS } from "./StudioRail";
import type { ReelInfo } from "./StudioTimeline";
import TeamSection from "./TeamSection";
import TripsSection from "./TripsSection";
import { useStudio, type StudioView } from "./useStudio";

// The one closable inspector panel on the right (a bottom sheet on narrow screens).
// Sections holding per-trip ui state (pending delete, "Copied") are keyed on `opened`,
// so that state is dropped whenever a different trip, a new trip or the demo is opened.
// `reel` is what the reel last reported (length, beats) for the open trip, or null; `onView`
// switches view through the shell, which also stops whatever is playing; `onPickMarker` selects
// a marker through the shell, which in Reel view also moves the playhead to it.

type Props = { baseUrl: string; userId: string; reel: ReelInfo | null; onView: (v: StudioView) => void; onPickMarker: (i: number) => void };

export default function StudioInspector({ baseUrl, userId, reel, onView, onPickMarker }: Props) {
  const section = useStudio((s) => s.section);
  const view = useStudio((s) => s.view);
  const opened = useStudio((s) => s.opened);
  const openSection = useStudio((s) => s.openSection);
  if (!section) return null;
  const title = SECTIONS.find((s) => s.id === section)?.label;

  return (
    <aside className="st-inspector st-glass" aria-label={title}>
      <div className="st-ins-head">
        <h2>{title}</h2>
        <button type="button" aria-label="Close panel" onClick={() => openSection(null)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12 M18 6L6 18" /></svg>
        </button>
      </div>
      {section === "trips" && <TripsSection key={opened} />}
      {section === "route" && <RouteSection />}
      {section === "look" && (view === "flyby" ? <FlybyLook /> : <ReelLook info={reel} />)}
      {section === "markers" && <MarkersSection onEditOnMap={() => onView("flyby")} onPick={onPickMarker} />}
      {section === "share" && <ShareSection key={opened} baseUrl={baseUrl} />}
      {section === "team" && <TeamSection userId={userId} />}
    </aside>
  );
}
