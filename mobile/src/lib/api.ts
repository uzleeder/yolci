/**
 * HTTP client for the Yölçi API (FastAPI, Yölçi/backend). The app signs in with a session token sent as
 * `Authorization: Bearer …` (no cookies, so no CSRF token is needed).
 *
 * EXPO_PUBLIC_API_URL: the backend's address. Local development defaults to http://localhost:8000
 * (web preview and iOS simulator); an Android emulator uses http://10.0.2.2:8000 and a real phone
 * your computer's network address or the deployed site.
 */
import { getItem, setItem } from "./storage";

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
const TOKEN_KEY = "yolci.session";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: { field?: string; message: string }[] = [],
  ) {
    super(message);
  }
}

let token: string | null = null;
let loaded = false;
const listeners = new Set<() => void>();

export async function loadToken(): Promise<string | null> {
  if (!loaded) {
    token = await getItem(TOKEN_KEY);
    loaded = true;
  }
  return token;
}

export async function saveToken(value: string | null): Promise<void> {
  token = value;
  loaded = true;
  await setItem(TOKEN_KEY, value);
  listeners.forEach((l) => l());
}

/** Called when the server says the session is gone (signed out elsewhere, expired). */
export function onTokenChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; raw?: Blob; contentType?: string; timeoutMs?: number } = {},
): Promise<T> {
  await loadToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (init.raw) {
    body = init.raw;
    headers["Content-Type"] = init.contentType ?? init.raw.type;
  } else if (init.body !== undefined) {
    body = JSON.stringify(init.body);
    headers["Content-Type"] = "application/json";
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 20_000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method: init.method ?? "GET", headers, body, signal: controller.signal });
  } catch {
    throw new ApiError(0, "network_error", "No connection. Check the internet and try again.");
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 && token) await saveToken(null);
  if (!res.ok) {
    try {
      const err = (await res.json()) as { error: { code: string; message: string; details?: ApiError["details"] } };
      throw new ApiError(res.status, err.error.code, err.error.message, err.error.details ?? []);
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(res.status, "http_error", `Request failed (${res.status}).`);
    }
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
