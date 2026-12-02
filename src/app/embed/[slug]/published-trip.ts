import { cache } from "react";
import { supabaseServer } from "@/lib/supabase-server";
import { tripRowToTrip, TRIP_COLS } from "@/lib/db";

type TripRowArg = Parameters<typeof tripRowToTrip>[0];

// One PUBLISHED trip by slug, read through RLS as an anonymous visitor: the only read behind
// the public embed pages (the fly-by and the reel). TRIP_COLS is the SAME column list the CMS
// reads, so the embed can never drift and silently drop a column (this once omitted `fly` —
// every tuned setting was ignored on the public page). cache() dedupes the metadata + page fetch.
export const getPublishedTrip = cache(async (slug: string) => {
  const sb = await supabaseServer();
  const { data } = await sb.from("trips").select(TRIP_COLS).eq("slug", slug).eq("published", true).maybeSingle();
  return data ? tripRowToTrip(data as TripRowArg) : null;
});
