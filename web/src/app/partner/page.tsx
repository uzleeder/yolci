import type { Metadata } from "next";
import { HotelPartner } from "@/components/taxi/HotelPartner";

export const metadata: Metadata = { title: "Hotel partner" };

export default function PartnerPage() {
  return <HotelPartner />;
}
