/**
 * Sheets and pickers that stay inside the app.
 *
 * React Native's `Modal` mounts at the document root on web, which puts it outside the phone frame
 * and across the whole browser window. This is the app's own overlay layer instead: a host mounted
 * once inside the frame, and `useOverlay` to put something on it from anywhere, however deep.
 *
 * The host renders its children and its layers as siblings, so a layer appearing or changing never
 * re-renders the app underneath it: `children` arrives as one element that React reuses. That is
 * what keeps a caller from re-rendering, handing over a fresh layer, and looping.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

type Host = { show: (key: string, node: ReactNode) => void; hide: (key: string) => void };
const OverlayContext = createContext<Host | null>(null);

export function OverlayHost({ children }: { children: ReactNode }) {
  const [layers, setLayers] = useState<readonly { key: string; node: ReactNode }[]>([]);
  const host = useMemo<Host>(
    () => ({
      show: (key, node) =>
        setLayers((old) => {
          const at = old.findIndex((l) => l.key === key);
          if (at < 0) return [...old, { key, node }];
          const next = [...old];
          next[at] = { key, node };
          return next;
        }),
      hide: (key) => setLayers((old) => (old.some((l) => l.key === key) ? old.filter((l) => l.key !== key) : old)),
    }),
    [],
  );

  return (
    <OverlayContext.Provider value={host}>
      <View style={{ flex: 1 }}>
        {children}
        {layers.map((l) => (
          <View key={l.key} style={StyleSheet.absoluteFill}>
            {l.node}
          </View>
        ))}
      </View>
    </OverlayContext.Provider>
  );
}

/**
 * Show `node` on the overlay layer while `open`. `key` keeps one caller's sheet apart from another's
 * and must be stable. Returns nothing: the caller renders nothing where it stands.
 */
export function useOverlay(key: string, open: boolean, node: ReactNode): void {
  const host = useContext(OverlayContext);
  const latest = useRef(host);
  latest.current = host;

  useEffect(() => {
    if (!host) return;
    if (open) host.show(key, node);
    else host.hide(key);
  }, [host, key, open, node]);

  // Only on unmount: a screen left while its sheet is open must not strand the layer.
  useEffect(() => () => latest.current?.hide(key), [key]);
}
