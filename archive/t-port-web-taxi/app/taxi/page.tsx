import type { Metadata } from "next";
import { TaxiHome } from "@/components/taxi/TaxiHome";

export const metadata: Metadata = { title: "Taxi" };

export default function TaxiPage() {
  return <TaxiHome />;
}
