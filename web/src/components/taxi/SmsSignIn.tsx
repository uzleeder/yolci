"use client";

import Image from "next/image";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { card, ErrorNote, input, label, primary, secondary, Tx, useTaxiData, useTx } from "./TaxiKit";
import { TelegramLoginButton } from "./TelegramLoginButton";
import { safeNextPath } from "@/lib/i18n";
import { notifySessionChanged } from "@/lib/session";
import { taxiApi } from "@/lib/taxi";

/** Sign-in with a 6-digit SMS code (the API sets the session cookies; no password). */
export function SmsSignIn({ next }: { next?: string }) {
  const id = useId();
  const tx = useTx();
  const router = useRouter();
  const { config } = useTaxiData();
  // How long a code is belongs to the server: it issues them, and a box built to a different
  // length can never hold one. Six until the config arrives, which is what the server defaults to.
  const digits = config?.otp_digits ?? 6;
  const [local, setLocal] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function send(phone: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await taxiApi.smsSend(phone);
      setSentTo(r.phone);
      setWait(r.resend_after_seconds);
      setCode("");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  function done() {
    notifySessionChanged();
    router.replace(safeNextPath(next) ?? "/admin");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!sentTo) return;
    setBusy(true);
    setError(null);
    try {
      await taxiApi.smsVerify(sentTo, code);
      done();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  if (config && !config.sms_login) {
    return (
      <div className={`${card} mx-auto max-w-md text-center`} role="status">
        <Tx k="signInOff" />
      </div>
    );
  }

  return (
    <div className={`${card} mx-auto max-w-md space-y-4`}>
      <div className="brand-sky flex items-center justify-around overflow-hidden rounded-2xl px-4 pt-2">
        <Image src="/wordmark-dark.png" alt="Yölçi" width={946} height={324} className="h-9 w-auto" />
        <Image src="/booking.webp" alt="" width={140} height={142} className="h-36 w-auto" unoptimized />
      </div>
      <h1 className="text-2xl font-bold">
        <Tx k="signInTitle" />
      </h1>
      <p className="text-sm text-muted">
        <Tx k="signInWhy" vars={{ n: digits }} />
      </p>
      {!sentTo && <TelegramLoginButton onSignedIn={done} />}
      {!sentTo ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            send(`+998${local.replace(/\D/g, "")}`);
          }}
        >
          <label htmlFor={`${id}-p`} className={label}>
            <Tx k="phone" />
          </label>
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-surface-2 px-3 py-2.5 font-semibold">+998</span>
            <input
              id={`${id}-p`}
              inputMode="tel"
              autoComplete="tel-national"
              required
              placeholder="90 123 45 67"
              value={local}
              onChange={(e) => setLocal(e.target.value.replace(/[^\d ]/g, "").slice(0, 12))}
              className={input}
            />
          </div>
          <button type="submit" disabled={busy || local.replace(/\D/g, "").length !== 9} className={`${primary} w-full`}>
            <Tx k="sendCode" />
          </button>
        </form>
      ) : (
        <form className="space-y-3" onSubmit={verify}>
          <p className="text-sm">
            <Tx k="codeSentTo" vars={{ phone: sentTo }} />
          </p>
          <label htmlFor={`${id}-c`} className={label}>
            <Tx k="code" />
          </label>
          <input
            id={`${id}-c`}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            pattern={`\\d{${digits}}`}
            maxLength={digits}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, digits))}
            className={`${input} text-center text-2xl tracking-[0.5em]`}
            aria-label={tx("code")}
          />
          <button type="submit" disabled={busy || code.length !== digits} className={`${primary} w-full`}>
            <Tx k="verify" />
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            {wait > 0 ? (
              <span className="text-muted">
                <Tx k="resendIn" vars={{ s: wait }} />
              </span>
            ) : (
              <button type="button" disabled={busy} onClick={() => send(sentTo)} className={secondary}>
                <Tx k="resend" />
              </button>
            )}
            <button type="button" onClick={() => setSentTo(null)} className="text-news underline">
              <Tx k="otherNumber" />
            </button>
          </div>
        </form>
      )}
      {config?.sms_development && (
        <p className="rounded-xl bg-gold/15 px-3 py-2 text-xs">
          {config.sms_dev_code ? (
            <Tx k="devFixedCode" vars={{ code: config.sms_dev_code }} />
          ) : (
            <Tx k="devCode" />
          )}
        </p>
      )}
      <ErrorNote error={error} />
    </div>
  );
}
