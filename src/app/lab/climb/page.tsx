import { notFound } from "next/navigation";
import ClimbReel from "@/components/ClimbReel";

// SPIKE — THROWAWAY. The night-climb reel experiment. Dev-only: it 404s in
// production so it can never go live by accident.
export const metadata = { title: "Climb reel — spike", robots: { index: false } };

export default function ClimbLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ClimbReel />;
}
