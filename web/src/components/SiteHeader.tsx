"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LanguageSelect } from "./LanguageSelect";
import { T } from "./T";
import { clientApi } from "@/lib/api";
import { I18N } from "@/lib/i18n";
import { notifySessionChanged, useMe } from "@/lib/session";

export function SiteHeader() {
  const [me] = useMe();
  const router = useRouter();

  async function signOut() {
    try {
      await clientApi<void>("/api/v1/auth/logout", { method: "POST" });
    } finally {
      notifySessionChanged();
      router.replace("/login");
    }
  }

  return (
    <header className="brand-sky shadow-soft">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-3 sm:px-6">
        <Link href="/admin" className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-white">
          <Image src="/brand-mark.png" alt="" width={38} height={38} className="rounded-xl bg-white p-1" />
          Yölçi <span className="text-sm font-semibold text-white/70">admin</span>
        </Link>
        <div className="flex items-center gap-2">
          <div className="rounded-full bg-white"><LanguageSelect compact /></div>
          {me.status === "ready" && (
            <>
              <span className="hidden text-sm text-white/70 sm:inline">{me.me.user.display_name ?? me.me.user.phone}</span>
              <button type="button" onClick={signOut} className="rounded-full px-3 py-1.5 text-sm font-medium text-white ring-1 ring-white/50 hover:bg-white/20">
                <T tr={I18N.signOut} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
