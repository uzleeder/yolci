/**
 * Small key-value storage. On phones the sign-in token lives in the OS keychain/keystore
 * (expo-secure-store); the web preview, which has no keychain, falls back to localStorage.
 *
 * The preview can show a second phone for the driver, which is this same app running in an
 * iframe. Same-origin frames share one localStorage, so with a single set of keys both phones
 * would read the same token and be the same signed-in person. Everything the framed copy stores
 * is therefore kept under its own prefix, which makes the two phones genuinely separate: each
 * holds its own session, language, theme and bar style, and signing out of one leaves the other
 * signed in.
 *
 * Only the preview ever frames the app, so on a device and in an ordinary browser tab the scope
 * is empty and the keys are exactly what they were. Nothing here separates anything on the
 * server: the two phones are two sign-ins, and the API tells them apart by their tokens, as it
 * would for two real people on two real phones.
 */
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { framedAsDriver } from "./frame";

const web = Platform.OS === "web";
const scope = framedAsDriver ? "driver:" : "";

export async function getItem(key: string): Promise<string | null> {
  if (web) {
    try {
      return globalThis.localStorage?.getItem(scope + key) ?? null;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

export async function setItem(key: string, value: string | null): Promise<void> {
  if (web) {
    try {
      if (value === null) globalThis.localStorage?.removeItem(scope + key);
      else globalThis.localStorage?.setItem(scope + key, value);
    } catch {
      // storage blocked: the value lasts for this session only
    }
    return;
  }
  if (value === null) await SecureStore.deleteItemAsync(key);
  else await SecureStore.setItemAsync(key, value);
}
