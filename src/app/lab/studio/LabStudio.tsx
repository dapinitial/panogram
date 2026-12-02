"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import TripStudio from "@/components/TripStudio";
import { browserSupabase } from "@/lib/supabase-browser";
import { resizeTripPhoto, type UploadPhoto } from "@/lib/trip-media";
import { labGate } from "./lab-gate";

// The dev page's Studio, with photos kept in this tab instead of storage: the same checks and
// resize as the real upload (JPEG, PNG or WebP only; 1600 px JPEG, no EXIF), then a local object
// URL. Nothing is sent anywhere, so drop → place → card can be checked without a sign-in.
// The short wait stands in for the network, so progress and a trip switch mid-drop can be seen.
// Those blob: URLs can never be saved (useStudioActions.save refuses any photo that is not https),
// and the page is shown only while signed out (lab-gate.ts says why).
// Every preview URL made here, released when the page goes (they are only ever shown in this tab).
const previews = new Set<string>();
const keepLocally: UploadPhoto = async (_tripId, file) => {
  const small = await resizeTripPhoto(file);
  if ("error" in small) return small;
  await new Promise((r) => setTimeout(r, 700));
  const url = URL.createObjectURL(small.file);
  previews.add(url);
  return { url };
};

export default function LabStudio() {
  const [session, setSession] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    const sb = browserSupabase();
    let live = true;
    const check = async () => (sb ? !!(await sb.auth.getSession()).data.session : false);
    void check().then((v) => { if (live) setSession(v); });
    // A sign-in in another tab while this one is open closes the Studio here too.
    const sub = sb?.auth.onAuthStateChange((_e, s) => setSession(!!s)).data.subscription;
    return () => { live = false; sub?.unsubscribe(); };
  }, []);

  useEffect(() => () => { for (const u of previews) URL.revokeObjectURL(u); previews.clear(); }, []);

  const gate = labGate(session);
  if (gate === "checking") return null;
  if (gate === "signed-in") {
    return (
      <main className="st-lab-refused">
        <p>You are signed in. The dev page is for signed-out checks: use the Studio.</p>
        <Link href="/studio">Open the Studio</Link>
      </main>
    );
  }
  return <TripStudio baseUrl="" userId="dev" uploadPhoto={keepLocally} />;
}
