import { Platform } from "react-native";
import type { Lang } from "@/lib/strings";

/**
 * Speech for T-AI, over whatever the device actually provides.
 *
 * In a browser that is the Web Speech API: recognition and a voice, both already there, free, and
 * needing no account. On a phone build there is nothing: the app carries no speech package, and
 * every service that would transcribe Uzbek (Google's, Yandex's) is paid and not set up. So
 * `canListen` is false on a phone, and the screens never offer a microphone that cannot hear —
 * see docs/yolci.md for what adding one would take.
 */
const BCP47: Record<Lang, string> = { uz: "uz-UZ", ru: "ru-RU", en: "en-US" };

interface Result {
  isFinal: boolean;
  0: { transcript: string };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: { length: number; [i: number]: Result } }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function engine(): (new () => Recognition) | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Whether this device can turn speech into text at all. */
export const canListen = engine() !== null;

/** Whether this device can read an answer out loud. */
export const canSpeak = Platform.OS === "web" && typeof window !== "undefined" && "speechSynthesis" in window;

export interface Listener {
  stop: () => void;
}

/**
 * Listen until `stop`, or until the speaker goes quiet and the browser decides the turn is over.
 * `onText` is called as the words arrive, with `final` true once they will not change again.
 */
export function listen(
  lang: Lang,
  onText: (text: string, final: boolean) => void,
  onDone: (error?: string) => void,
): Listener {
  const Engine = engine();
  if (!Engine) {
    onDone("unsupported");
    return { stop: () => {} };
  }
  const rec = new Engine();
  rec.lang = BCP47[lang];
  rec.continuous = false;
  rec.interimResults = true;
  let failed: string | undefined;
  rec.onresult = (e) => {
    let text = "";
    let final = false;
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
      if (e.results[i].isFinal) final = true;
    }
    onText(text.trim(), final);
  };
  rec.onerror = (e) => {
    failed = e.error;
  };
  rec.onend = () => onDone(failed);
  try {
    rec.start();
  } catch {
    onDone("start-failed");
  }
  return { stop: () => rec.abort() };
}

/** Read an answer out loud, where there is a voice to do it. */
export function speak(text: string, lang: Lang) {
  if (!canSpeak) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const say = new SpeechSynthesisUtterance(text);
  say.lang = BCP47[lang];
  synth.speak(say);
}

/** Stop the voice mid-sentence. */
export function hush() {
  if (canSpeak) window.speechSynthesis.cancel();
}
