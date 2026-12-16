import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Loads data when the screen comes into view and every `everyMs` while it stays in view. The app
 * has no live connection yet; urgent news (new booking, confirmation) also arrives in Telegram.
 */
export function useLoad<T>(load: () => Promise<T>, everyMs = 15_000) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  }, [load]);

  const reload = useCallback(async () => {
    setBusy(true);
    try {
      setData(await latest.current());
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
      if (!everyMs) return undefined;
      const timer = setInterval(reload, everyMs);
      return () => clearInterval(timer);
    }, [reload, everyMs]),
  );
  return { data, error, busy, reload };
}

/** Runs an action, keeping its busy and error state. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (e) {
      setError(e);
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}
