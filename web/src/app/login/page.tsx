import type { Metadata } from "next";
import { Suspense } from "react";
import { SmsSignIn } from "@/components/taxi/SmsSignIn";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense fallback={<div className="mx-auto h-64 max-w-md animate-pulse rounded-3xl bg-surface" />}>
      <SignInWithNext searchParams={searchParams} />
    </Suspense>
  );
}

async function SignInWithNext({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const next = (await searchParams).next;
  return <SmsSignIn next={Array.isArray(next) ? next[0] : next} />;
}
