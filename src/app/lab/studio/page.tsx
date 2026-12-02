import { notFound } from "next/navigation";
import StudioMock from "@/components/StudioMock";

// MOCKUP — THROWAWAY. The proposed Studio layout round the reel spike.
// Dev-only: it 404s in production so it can never go live by accident.
export const metadata = { title: "Studio — layout mockup", robots: { index: false } };

export default function StudioLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <StudioMock />;
}
