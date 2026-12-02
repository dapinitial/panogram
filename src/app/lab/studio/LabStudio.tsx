"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import TripStudio from "@/components/TripStudio";
import { browserSupabase } from "@/lib/supabase-browser";
import type { UploadPhoto } from "@/lib/trip-media";
import { labGate } from "./lab-gate";

// The dev page's Studio. Photos are added as in the real Studio: resized and kept in this tab as
// local previews (pending-photos.ts) until a save uploads them. Here the upload is a stand-in that
// stores nothing and says so, so a save with kept photos stops before anything is written, and nothing
// is ever sent to storage. The page is shown only while signed out (lab-gate.ts says why).
const storeNothing: UploadPhoto = async () => ({ error: "The dev page keeps photos in this tab: nothing is uploaded." });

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
  return <TripStudio baseUrl="" userId="dev" uploadPhoto={storeNothing} />;
}
