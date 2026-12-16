import type { Metadata } from "next";
import { Suspense } from "react";
import { TaxiSignIn } from "@/components/taxi/TaxiSignIn";

export const metadata: Metadata = { title: "Sign in with Telegram", robots: { index: false } };

export default function TaxiLoginPage({ searchParams }: PageProps<"/taxi/login">) {
  return (
    <div className="px-3 py-8 sm:px-6">
      <Suspense fallback={<div className="mx-auto h-64 max-w-md animate-pulse rounded-3xl bg-surface" />}>
        <SignInWithNext searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SignInWithNext({ searchParams }: { searchParams: PageProps<"/taxi/login">["searchParams"] }) {
  const next = (await searchParams).next;
  return <TaxiSignIn next={Array.isArray(next) ? next[0] : next} />;
}
