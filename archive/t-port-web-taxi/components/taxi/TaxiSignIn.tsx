"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../Icons";
import { card, primary, Tx, useTaxiData } from "./TaxiKit";
import { safeNextPath } from "@/lib/format";
import { notifySessionChanged } from "@/lib/session";
import { taxiApi } from "@/lib/taxi";

/**
 * Telegram sign-in: open the bot with a one-time code, then poll until the bot has confirmed the
 * phone number (docs/taxi-pilot-spec.md, section 8).
 */
export function TaxiSignIn({ next }: { next?: string }) {
  const router = useRouter();
  const { config } = useTaxiData();
  const [state, setState] = useState<"idle" | "waiting" | "expired" | "error">("idle");
  const code = useRef<string | null>(null);

  useEffect(() => {
    if (state !== "waiting") return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (stopped || !code.current) return;
      try {
        const result = await taxiApi.telegramFinish(code.current);
        if (result === "done") {
          notifySessionChanged();
          router.replace(safeNextPath(next) ?? "/taxi");
          return;
        }
      } catch (e) {
        if (!stopped) setState((e as { status?: number }).status === 410 ? "expired" : "error");
        return;
      }
      if (!stopped) timer = setTimeout(tick, 2500);
    };
    timer = setTimeout(tick, 2500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [state, next, router]);

  async function open() {
    // Open the window first (synchronously in the click) so browsers don't block it as a pop-up.
    const win = window.open("about:blank", "_blank");
    try {
      const started = await taxiApi.telegramStart();
      code.current = started.code;
      if (win) win.location.href = started.bot_url;
      else window.location.href = started.bot_url;
      setState("waiting");
    } catch {
      win?.close();
      setState("error");
    }
  }

  return (
    <div className={`${card} mx-auto max-w-md space-y-4 text-center`}>
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue/15 text-blue">
        <Icon name="send" className="h-7 w-7" />
      </span>
      <h1 className="text-2xl font-bold">
        <Tx k="signInTitle" />
      </h1>
      <p className="text-sm text-muted">
        <Tx k="signInWhy" />
      </p>
      {config && !config.telegram_login ? (
        <p role="status" className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
          <Tx k="signInOff" />
        </p>
      ) : (
        <>
          <button type="button" onClick={open} className={`${primary} w-full`} disabled={!config}>
            <Icon name="send" className="h-4 w-4" /> <Tx k="signInButton" />
          </button>
          <p className="text-xs text-muted">
            <Tx k="signInSteps" />
          </p>
        </>
      )}
      {state === "waiting" && (
        <p role="status" className="animate-pulse text-sm font-medium text-blue">
          <Tx k="signInWaiting" />
        </p>
      )}
      {state === "expired" && (
        <p role="alert" className="text-sm text-danger">
          <Tx k="signInExpired" />
        </p>
      )}
      {state === "error" && (
        <p role="alert" className="text-sm text-danger">
          <Tx k="error" />
        </p>
      )}
    </div>
  );
}
