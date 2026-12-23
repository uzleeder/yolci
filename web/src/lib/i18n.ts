/**
 * Interface languages: English and Uzbek (Latin). <T> renders both and CSS shows the one matching
 * <html lang> (set before first paint from the saved choice or the browser's).
 *
 * Russian was here and is deliberately gone: this panel is operated from Sariosiyo, by staff who
 * work in Uzbek, and a third column of text nobody reads is a third column to keep correct. An
 * admin whose saved choice was "ru" is moved to Uzbek rather than left on a language the panel no
 * longer renders -- see app/layout.tsx, where that is done before the first paint.
 */

import { uzOut } from "./uz-alphabet";

export const LANGS = ["en", "uz"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_LABEL: Record<Lang, string> = { en: "English", uz: "Oʻzbek" };
export const LANG_SHORT: Record<Lang, string> = { en: "EN", uz: "UZ" };
export const LANG_KEY = "yolci.lang";

export type Tr = Record<Lang, string>;

/** A translation in ``lang``; Uzbek in the configured official alphabet (lib/uz-alphabet.ts). */
export function inLang(tr: Tr, lang: Lang): string {
  return lang === "uz" ? uzOut(tr.uz) : tr[lang];
}

const t = (en: string, uz: string): Tr => ({ en, uz });

export const I18N = {
  "nav.language": t("Language", "Til"),
  signOut: t("Sign out", "Chiqish"),
};

export type Key = keyof typeof I18N;

/** Fill "{name}" placeholders. */
export function fill(text: string, vars?: Record<string, string | number>): string {
  return vars ? text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : text;
}

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

/** Only same-site relative paths are allowed as post-login redirects (prevents open redirects). */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  if (/[\r\n\t]/.test(next) || next.length > 512) return null;
  return next;
}
