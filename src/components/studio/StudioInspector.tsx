"use client";

import FlybyLook from "./FlybyLook";
import MarkersSection from "./MarkersSection";
import RouteSection from "./RouteSection";
import ShareSection from "./ShareSection";
import { SECTIONS } from "./StudioRail";
import TeamSection from "./TeamSection";
import TripsSection from "./TripsSection";
import { useStudio } from "./useStudio";

// The one closable inspector panel on the right (a bottom sheet on narrow screens).
// Sections holding per-trip ui state (pending delete, "Copied") are keyed on `opened`,
// so that state is dropped whenever a different trip, a new trip or the demo is opened.

export default function StudioInspector({ baseUrl, userId }: { baseUrl: string; userId: string }) {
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
      {section === "look" && (view === "flyby" ? <FlybyLook /> : <p className="st-hint">Reel view arrives in the next step.</p>)}
      {section === "markers" && <MarkersSection />}
      {section === "share" && <ShareSection key={opened} baseUrl={baseUrl} />}
      {section === "team" && <TeamSection userId={userId} />}
    </aside>
  );
}
