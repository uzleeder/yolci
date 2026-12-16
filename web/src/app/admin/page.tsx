import type { Metadata } from "next";
import { TaxiAdmin } from "@/components/taxi/TaxiAdmin";

export const metadata: Metadata = { title: "Operations" };

export default function AdminPage() {
  return <TaxiAdmin />;
}
