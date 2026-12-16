import type { Metadata } from "next";
import { TaxiAdmin } from "@/components/taxi/TaxiAdmin";

export const metadata: Metadata = { title: "Taxi admin", robots: { index: false } };

export default function TaxiAdminPage() {
  return <TaxiAdmin />;
}
