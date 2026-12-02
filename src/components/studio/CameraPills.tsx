"use client";

import type { ReelConfig } from "@/lib/reel/types";
import { track } from "@/lib/telemetry";
import { Field, Pills } from "./controls";
import { useStudio } from "./useStudio";

// The reel's camera (fly.reel.camera): "Close", the reel's own, low behind the head (the key unset),
// or "Fly-by", the fly-by's flight (src/lib/reel/camera-flyby.ts). In both Look panels.

type Camera = NonNullable<ReelConfig["camera"]> | "";
const CAMERAS: { id: Camera; label: string }[] = [{ id: "", label: "Close" }, { id: "flyby", label: "Fly-by" }];

export default function CameraPills() {
  const camera: Camera = useStudio((s) => s.draft?.fly.reel?.camera) ?? "";
  const patchReel = useStudio((s) => s.patchReel);
  const set = (v: Camera) => {
    if (v === camera) return;
    patchReel({ camera: v || undefined }); track("trip_reel_camera", { props: { camera: v || "close" } });
  };
  return (<>
    <Field label="Camera" group>
      <Pills label="Camera" value={camera} options={CAMERAS} onChange={set} />
    </Field>
    {camera === "flyby" && <p className="st-hint">The fly-by&apos;s flight: bird&apos;s-eye up the trail, then a slow circle at the top. Its angle comes from the Fly-by view&apos;s Look panel.</p>}
  </>);
}
