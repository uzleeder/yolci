import type { Metadata } from "next";
import { TaxiDriver } from "@/components/taxi/TaxiDriver";

export const metadata: Metadata = { title: "Taxi driver", robots: { index: false } };

export default function TaxiDriverPage() {
  return <TaxiDriver />;
}
