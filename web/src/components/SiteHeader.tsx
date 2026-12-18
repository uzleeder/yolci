"use client";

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
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-3 sm:px-6">
        <Link href="/admin" className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-navy">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue text-white">T</span>
          TBOR <span className="text-sm font-semibold text-muted">admin</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSelect compact />
          {me.status === "ready" && (
            <>
              <span className="hidden text-sm text-muted sm:inline">{me.me.user.display_name ?? me.me.user.phone}</span>
              <button type="button" onClick={signOut} className="rounded-full px-3 py-1.5 text-sm font-medium text-ink ring-1 ring-line hover:ring-blue/60">
                <T tr={I18N.signOut} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
