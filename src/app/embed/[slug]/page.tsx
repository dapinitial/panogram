import { notFound } from "next/navigation";
import type { Metadata } from "next";
import TripGlobe from "@/components/TripGlobe";
import TripReel from "@/components/reel/TripReel";
import { embedView } from "@/lib/reel/embed-view";
import { getPublishedTrip as getTrip } from "./published-trip";

// White-label, chrome-free 3D fly-by for one trip — embedded on external sites
// via <iframe src=".../embed/<slug>">. Public: reads a PUBLISHED trip by slug
// through RLS (anonymous). Cross-origin framing is allowed in src/proxy.ts for
// the /embed path. Autoplays + loops the tour (a ▶ appears if autoplay is off).
// The same URL plays the trip's reel, full frame, when the Studio's "Reel style" switch
// is on (or ?view=reel) and the trip can play one; ?view=flyby always plays the fly-by.
// See lib/reel/embed-view.ts and docs/decisions/0005-one-embed-two-styles.md.

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ view?: string | string[] }> };
// A repeated ?view= is not a choice: it counts as no parameter.
const viewOf = async (searchParams: Props["searchParams"]) => { const v = (await searchParams).view; return typeof v === "string" ? v : undefined; };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const trip = await getTrip(slug);
  const reel = !!trip && embedView(trip, await viewOf(searchParams)) === "reel";
  return {
    title: trip ? `${trip.title} — ${reel ? "reel" : "3D fly-by"}` : "Fly-by",
    robots: { index: false, follow: false },
  };
}

export default async function EmbedPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const trip = await getTrip(slug);
  if (!trip) notFound();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://panogram-fxfju.ondigitalocean.app";
  if (embedView(trip, await viewOf(searchParams)) === "reel" && trip.fly.reel) {
    return (
      <main className="embed-stage">
        <TripReel mode="embed" route={trip.route} markers={trip.markers} title={trip.title || "Untitled trip"}
          region={trip.region} color={trip.color} config={trip.fly.reel} flyPitch={trip.fly.pitch} autoplay={trip.autoplay} />
        <a className="embed-brand embed-brand--reel" href={site} target="_blank" rel="noopener noreferrer">Panogram</a>
      </main>
    );
  }
  return (
    <main className="embed-stage">
      <TripGlobe route={trip.route} markers={trip.markers} color={trip.color} fly={trip.fly}
        autoplay={trip.autoplay} loop showPlay={!trip.autoplay} showLabels stopOnInteract neutral />
      <a className="embed-brand" href={site} target="_blank" rel="noopener noreferrer">Panogram</a>
    </main>
  );
}
