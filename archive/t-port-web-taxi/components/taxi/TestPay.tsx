"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { card, danger, ErrorNote, primary, SignedIn, Tx } from "./TaxiKit";
import { taxiApi } from "@/lib/taxi";

/** Development sandbox standing in for a payment system's page: no money moves. */
export function TestPay({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function finish(paid: boolean) {
    setBusy(true);
    setError(null);
    try {
      await taxiApi.completeTestPayment(paymentId, paid);
      router.replace("/taxi/my");
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  return (
    <SignedIn next={`/taxi/pay/test/${paymentId}`}>
      <div className={`${card} mx-auto max-w-md space-y-4 text-center`}>
        <h1 className="text-2xl font-bold">
          <Tx k="testPayTitle" />
        </h1>
        <p className="rounded-xl bg-gold/20 px-3 py-2 text-sm">
          <Tx k="testPayNote" />
        </p>
        <div className="flex justify-center gap-2">
          <button type="button" disabled={busy} onClick={() => finish(true)} className={primary}>
            <Tx k="testPaySuccess" />
          </button>
          <button type="button" disabled={busy} onClick={() => finish(false)} className={danger}>
            <Tx k="testPayFail" />
          </button>
        </div>
        <ErrorNote error={error} />
      </div>
    </SignedIn>
  );
}
