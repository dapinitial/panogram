import { notFound } from "next/navigation";
import TripReel from "@/components/reel/TripReel";
import { FEATURED, featuredPlot } from "@/lib/featured";
import type { TripMarker } from "@/lib/db";
import type { ReelConfig } from "@/lib/reel/types";

// Dev-only harness for the reel player, on the Pico de Orizaba demo route. It 404s in production.
// ?export=1 → the bare export frame (window.__reel.frame(t)); ?wx=snow|rain → weather;
// ?markers=1 → three test markers: a safety-critical rappel note, a camp note, two photos;
// ?wide=1 → the reel filling the whole window as the embed shows it (/embed/<slug>?view=reel);
// ?autoplay=0 → a trip set not to auto-play: the embed waits on the title frame for a tap;
// ?camera=flyby → the fly-by's camera under the reel's overlay (?pitch=40..78, the fly-by's angle);
// ?story=day → the Day story, with no clock;
// ?link=1 (with ?markers=1) → the two photos of "View" and the rappel note's photo, one of the two with a link:
// the card's "See more ↗" on one photo and not the other, and on a safety-critical card.
export const metadata = { title: "Reel — lab", robots: { index: false } };

export default async function ReelLabPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  const f = FEATURED[0], plot = featuredPlot(f);
  const exportMode = q.export === "1";
  const at = (i: number) => { const p = f.route[0][i]; return { lat: p.lat, lng: p.lng }; };
  const markers: TripMarker[] = q.markers === "1" ? [
    { ...at(30), label: "Camp", poiType: "camp", caption: "Tents at the hut" },
    { ...at(60), label: "Rappel", poiType: "rappel", caption: "Two bolts on the left", ...(q.link === "1" && { photos: ["/panogram-mark.png"] }) },
    { ...at(90), label: "View", poiType: "other", photos: ["/panogram-mark.png", "/lab/kaf-logo-white.png"] },
  ] : plot.markers;
  const weather = q.wx === "snow" || q.wx === "rain" ? q.wx : undefined;
  const story: ReelConfig = q.story === "day" ? { story: "day" } : { story: "alpine-start", startClock: "01:00", summitClock: "07:05" };
  const links = q.link === "1" ? { photoLinks: { "/panogram-mark.png": "https://example.com/album" } } : {};
  const config: ReelConfig = { ...story, ...links, ...(weather && { weather }), ...(q.camera === "flyby" && { camera: "flyby" }) };
  const flyPitch = q.pitch ? Number(q.pitch) : undefined;
  const reel = <TripReel mode={exportMode ? "export" : "embed"} route={plot.route} markers={markers}
    title={plot.title.split(" — ")[0]} region={f.region} color={plot.color ?? ""} config={config} flyPitch={flyPitch} autoplay={q.autoplay !== "0"} />;
  // The wordmark as the embed places it (it links nowhere here).
  if (q.wide === "1" && !exportMode) return <main className="embed-stage">{reel}<span className="embed-brand embed-brand--reel">Panogram</span></main>;
  return (
    <div className={"reel-lab" + (exportMode ? " reel-lab--export" : "")}>
      <div className="reel-lab-frame">{reel}</div>
    </div>
  );
}
