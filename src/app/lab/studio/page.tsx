import { notFound } from "next/navigation";
import LabStudio from "./LabStudio";

// The real Studio, for dev checks without a sign-in. Reads go through RLS as an anonymous
// visitor (published trips only) and saves are refused by RLS: the layout, the fly-by and
// the reel can be checked, nothing can be written. Photos stay in the tab (LabStudio), never
// in storage. Dev-only: it 404s in production.
export const metadata = { title: "Studio — dev check", robots: { index: false } };

export default function StudioLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <LabStudio />;
}
