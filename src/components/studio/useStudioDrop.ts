"use client";

import { useState } from "react";
import { track } from "@/lib/telemetry";
import { addPhotoFiles } from "./photo-add";
import { DROP_TEXT, leftOutText, photoDropBlocker, photosLeftOutText, planDrop } from "./route-drop";
import { SHEET_MEDIA } from "./sheet";
import { hasRoute, useStudio } from "./useStudio";
import { useRouteDrop } from "./useRouteDrop";
import { useStudioActions } from "./useStudioActions";

// Files dropped anywhere on the Studio (route-drop.ts decides what a drop is). A route is imported; on a
// trip that already has one it asks first: a drop is far easier to make by accident than the file
// picker, and the trip may be live. The question is tied to the trip it was dropped on (`opened`), so
// opening another trip drops it rather than asking it of that one. Photos go through the one add
// pipeline (photo-add.ts), placed by their own GPS; then, on a desktop, the Markers panel opens so the
// result is in view (on a phone it would cover the film; the alerts' line says what happened).

const desktop = () => !window.matchMedia(SHEET_MEDIA).matches;

export function useStudioDrop() {
  const { setError, openSection } = useStudio.getState();
  const { importFile } = useStudioActions();
  const opened = useStudio((s) => s.opened);
  const draft = useStudio((s) => s.draft);
  const [pendingRoute, setPendingRoute] = useState<{ file: File; leftOut: number; openedAt: number } | null>(null);
  const askReplace = pendingRoute?.openedAt === opened ? pendingRoute : null;

  const importDropped = async (file: File, leftOut: number) => {
    const format = await importFile(file);
    if (!format) return; // importFile has shown why
    track("plot_import", { props: { format, from: "studio_drop" } });
    if (leftOut) setError(leftOutText(file.name, leftOut));
  };
  const blocker = (d = useStudio.getState().draft) => photoDropBlocker({ draft: !!d, saved: !!d?.id, routed: hasRoute(d) });

  const dragging = useRouteDrop((files) => {
    const plan = planDrop(files);
    if (!plan) return;
    if ("refuse" in plan) { setError(plan.refuse); return; }
    if ("photos" in plan) {
      const why = blocker();
      if (why) { setError(why); return; }
      void addPhotoFiles(plan.photos, "gps", "drop", plan.leftOut ? photosLeftOutText(plan.leftOut) : "")
        .then((r) => { if (r && desktop()) openSection("markers"); });
      return;
    }
    const st = useStudio.getState();
    if (!hasRoute(st.draft)) { void importDropped(plan.route, plan.leftOut); return; }
    setError(""); // an earlier toast is not about this question
    setPendingRoute({ file: plan.route, leftOut: plan.leftOut, openedAt: st.opened });
  });

  // While photos are dragged: what a drop will do, or why it cannot yet.
  const target = !dragging ? null : dragging === "photos" ? blocker(draft) ?? DROP_TEXT.photosTarget : DROP_TEXT.target;
  return {
    target, askReplace,
    replace: () => { if (!askReplace) return; setPendingRoute(null); void importDropped(askReplace.file, askReplace.leftOut); },
    keep: () => setPendingRoute(null),
  };
}
