import { notFound } from "next/navigation";
import type { Metadata } from "next";
import TripGlobe from "@/components/TripGlobe";
import { getPublishedTrip as getTrip } from "./published-trip";

// White-label, chrome-free 3D fly-by for one trip — embedded on external sites
// via <iframe src=".../embed/<slug>">. Public: reads a PUBLISHED trip by slug
// through RLS (anonymous). Cross-origin framing is allowed in src/proxy.ts for
// the /embed path. Autoplays + loops the tour (a ▶ appears if autoplay is off).

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const trip = await getTrip(slug);
  return {
    title: trip ? `${trip.title} — 3D fly-by` : "Fly-by",
    robots: { index: false, follow: false },
  };
}

export default async function EmbedPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await getTrip(slug);
  if (!trip) notFound();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://panogram-fxfju.ondigitalocean.app";
  return (
    <main className="embed-stage">
      <TripGlobe route={trip.route} markers={trip.markers} color={trip.color} fly={trip.fly}
        autoplay={trip.autoplay} loop showPlay={!trip.autoplay} showLabels stopOnInteract neutral />
      <a className="embed-brand" href={site} target="_blank" rel="noopener noreferrer">Panogram</a>
    </main>
  );
}
