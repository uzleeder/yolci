import type { Metadata } from "next";
import { Suspense } from "react";
import { TestPay } from "@/components/taxi/TestPay";

export const metadata: Metadata = { title: "Test payment", robots: { index: false } };

export default function TestPayPage({ params }: PageProps<"/taxi/pay/test/[id]">) {
  return (
    <div className="px-3 py-8 sm:px-6">
      <Suspense fallback={<div className="mx-auto h-48 max-w-md animate-pulse rounded-3xl bg-surface" />}>
        <WithId params={params} />
      </Suspense>
    </div>
  );
}

async function WithId({ params }: { params: PageProps<"/taxi/pay/test/[id]">["params"] }) {
  return <TestPay paymentId={(await params).id} />;
}
