import { notFound } from "next/navigation";
import LabStudio from "./LabStudio";

// The real Studio, for dev checks while signed out: reads go through RLS as an anonymous visitor
// (published trips only). Signed in, it shows only a pointer to /studio, because the Studio here
// would act with that session (LabStudio, lab-gate.ts). Photos stay in the tab as local previews,
// never in storage: a save that would upload them stops instead. Dev-only: it 404s in production.
export const metadata = { title: "Studio — dev check", robots: { index: false } };

export default function StudioLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <LabStudio />;
}
