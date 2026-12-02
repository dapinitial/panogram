"use client";

import { useSyncExternalStore } from "react";
import { isPending, pendingVersion, subscribePending } from "./pending-photos";
import { pendingIn } from "./photo-save";
import { pendingText } from "./photo-words";
import { useStudio } from "./useStudio";

// In the Markers panel while any photo of the open trip is kept on this computer (pending-photos.ts):
// it is not uploaded until the trip is saved.
export default function PendingNote() {
  useSyncExternalStore(subscribePending, pendingVersion, () => 0); // re-read when what is kept changes
  const draft = useStudio((s) => s.draft);
  const text = draft ? pendingText(pendingIn(draft, isPending).length) : "";
  return text ? <p className="st-hint st-pending" role="status">{text}</p> : null;
}
