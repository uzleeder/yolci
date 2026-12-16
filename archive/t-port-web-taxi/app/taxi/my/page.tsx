import type { Metadata } from "next";
import { TaxiMy } from "@/components/taxi/TaxiMy";

export const metadata: Metadata = { title: "My taxi trips", robots: { index: false } };

export default function TaxiMyPage() {
  return <TaxiMy />;
}
