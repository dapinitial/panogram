import { notFound } from "next/navigation";
import type { Metadata } from "next";
import TripReel from "@/components/reel/TripReel";
import { reelReady } from "@/lib/reel/ready";
import { getPublishedTrip } from "../published-trip";

// The reel of one PUBLISHED trip, view-only: no sign-in, no editing, nothing written. It plays
// the saved trip exactly as the Studio's Reel view shows it (same player, "embed" mode: it
// plays by itself, loops, and a tap pauses). A trip only has a reel once an editor has chosen
// a story or entered a real day in the Studio and saved; until then this page says so.
// Under /embed, so it may be framed on other sites like the fly-by (src/proxy.ts).

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const trip = await getPublishedTrip(slug);
  return {
    title: trip ? `${trip.title} — reel` : "Reel",
    robots: { index: false, follow: false },
  };
}

export default async function EmbedReelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await getPublishedTrip(slug);
  if (!trip) notFound();
  const config = trip.fly.reel;
  if (!config || !reelReady(trip.route, config)) {
    return (
      <main className="embed-stage">
        <div className="embed-missing">
          <span className="embed-missing-glyph" aria-hidden>⛰</span>
          <p>This trip has no reel yet.</p>
        </div>
      </main>
    );
  }
  return (
    <main className="reel-page">
      <div className="reel-page-frame">
        <TripReel mode="embed" route={trip.route} markers={trip.markers} title={trip.title || "Untitled trip"}
          region={trip.region} color={trip.color} config={config} flyPitch={trip.fly.pitch} autoplay={trip.autoplay} />
      </div>
    </main>
  );
}
