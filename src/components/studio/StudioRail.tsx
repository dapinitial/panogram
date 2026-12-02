"use client";

import type { SectionId } from "./useStudio";
import { useStudio } from "./useStudio";

// The left icon rail: one button per inspector section. Clicking the open one closes it.
// SECTIONS is the one list of sections; the inspector reads its titles from here.

export const SECTIONS: { id: SectionId; label: string; icon: string }[] = [
  { id: "trips", label: "Trips", icon: "M4 7l8-4 8 4-8 4-8-4z M4 12l8 4 8-4 M4 17l8 4 8-4" },
  { id: "route", label: "Route", icon: "M5 19c5 0 3-7 7-7s2-7 7-7 M5 19h.01 M19 5h.01" },
  { id: "look", label: "Look", icon: "M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z" },
  { id: "markers", label: "Markers", icon: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" },
  { id: "share", label: "Share", icon: "M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" },
  { id: "team", label: "Team", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20a6.5 6.5 0 0 1 13 0 M16 4.6a3.5 3.5 0 0 1 0 6.3 M18 14.3a6.5 6.5 0 0 1 3.5 5.7" },
];

export default function StudioRail() {
  const section = useStudio((s) => s.section);
  const openSection = useStudio((s) => s.openSection);
  return (
    <nav className="st-rail st-glass" aria-label="Sections">
      {SECTIONS.map((s) => (
        <button key={s.id} type="button" className={section === s.id ? "is-on" : ""} aria-label={s.label} title={s.label}
          aria-pressed={section === s.id} onClick={() => openSection(section === s.id ? null : s.id)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={s.icon} /></svg>
        </button>
      ))}
    </nav>
  );
}
