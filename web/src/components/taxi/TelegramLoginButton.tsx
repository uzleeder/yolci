"use client";

import { useEffect, useRef, useState } from "react";
import { ErrorNote, Tx, useTaxiData } from "./TaxiKit";
import { taxiApi, type TelegramUser } from "@/lib/taxi";

const WIDGET = "https://telegram.org/js/telegram-widget.js?22";
const CALLBACK = "onTelegramAuth";
const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * Telegram's own sign-in button.
 *
 * The button itself is an iframe served by Telegram, so it appears only on the domain registered
 * with BotFather (`/setdomain`). Anywhere else — localhost included — the slot stays empty and the
 * phone form underneath is still the way in, which is why this renders no button of its own.
 *
 * It signs in a person whose Telegram is already tied to a Yölçi account. Telegram's button proves
 * who somebody is but never gives their phone number, so it cannot create one: the API answers
 * `telegram_not_linked` and the message tells them to use their phone once.
 */
export function TelegramLoginButton({ onSignedIn }: { onSignedIn: () => void }) {
  const { config } = useTaxiData();
  const bot = config?.telegram_bot;
  const slot = useRef<HTMLDivElement>(null);
  const signedIn = useRef(onSignedIn);
  const [error, setError] = useState<unknown>(null);
  // The widget arrives asynchronously. Until Telegram has put its iframe in the slot there is
  // nothing to divide from the phone form, so the divider waits for it.
  const [drawn, setDrawn] = useState(false);

  // Kept in a ref so that a caller re-creating the callback each render does not tear the widget
  // down and build it again.
  useEffect(() => {
    signedIn.current = onSignedIn;
  }, [onSignedIn]);

  useEffect(() => {
    const host = slot.current;
    // On a development machine Telegram draws "Bot domain invalid" instead of a button, because
    // the domain registered with BotFather can never be localhost. Nothing is injected there, so
    // the slot stays empty and the divider never appears. Anywhere else that message is left to
    // show: it is exactly what whoever is registering the domain needs to see.
    if (!bot || !host || LOCAL.has(window.location.hostname)) return;
    // The widget calls a function by name on window, so it cannot be handed a closure directly.
    (window as unknown as Record<string, unknown>)[CALLBACK] = (user: TelegramUser) => {
      setError(null);
      taxiApi
        .telegramWidget(user)
        .then(() => signedIn.current())
        .catch(setError);
    };
    const script = document.createElement("script");
    script.src = WIDGET;
    script.async = true;
    script.setAttribute("data-telegram-login", bot);
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "12");
    script.setAttribute("data-userpic", "false");
    script.setAttribute("data-onauth", `${CALLBACK}(user)`);
    host.appendChild(script);
    const appeared = new MutationObserver(() => setDrawn(host.querySelector("iframe") !== null));
    appeared.observe(host, { childList: true });
    return () => {
      appeared.disconnect();
      setDrawn(false);
      host.replaceChildren();
      delete (window as unknown as Record<string, unknown>)[CALLBACK];
    };
  }, [bot]);

  if (!bot) return null;
  return (
    <div className={drawn ? "space-y-4" : undefined}>
      <div ref={slot} className="flex justify-center" />
      {drawn && <ErrorNote error={error} />}
      {drawn && (
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-line" />
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            <Tx k="orWithPhone" />
          </span>
          <span className="h-px flex-1 bg-line" />
        </div>
      )}
    </div>
  );
}
