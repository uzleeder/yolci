import { Exo2_800ExtraBold_Italic, useFonts } from "@expo-google-fonts/exo-2";
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { OverlayHost } from "@/components/Overlay";
import { PhoneFrame } from "@/components/PhoneFrame";
import { AppProvider, useApp } from "@/lib/state";
import { INTER } from "@/lib/typeface";
import { color } from "@/theme";

export default function RootLayout() {
  // Exo 2 is the "BOR" of the wordmark; Inter is the design's typeface, and every other word in
  // the app is set in it. Text shows in the system font until they load.
  useFonts({
    Exo2_800ExtraBold_Italic,
    [INTER.regular]: require("../../assets/fonts/Inter-Regular.ttf"),
    [INTER.bold]: require("../../assets/fonts/Inter-Bold.ttf"),
  });
  return (
    <AppProvider>
      <Themed />
    </AppProvider>
  );
}

/**
 * Everything below is redrawn when the theme changes (the key), so every screen reads the new
 * palette. Account, language and other app state live above it and are kept.
 */
function Themed() {
  const { theme } = useApp();
  const pathname = usePathname();
  const lastPath = useRef(pathname);
  const lastTheme = useRef(theme);
  useEffect(() => {
    if (lastTheme.current !== theme && Platform.OS !== "web") {
      // Phones start the redrawn navigator at the first screen; go back to where the user was.
      const path = lastPath.current;
      setTimeout(() => router.replace(path as never), 0);
    }
    lastTheme.current = theme;
  }, [theme]);
  useEffect(() => {
    lastPath.current = pathname;
  }, [pathname]);

  return (
    <PhoneFrame key={theme}>
      <SafeAreaProvider>
        <OverlayHost>
        <StatusBar style="light" />
        {/* The navigator paints its own container before any screen is drawn, and left to
            itself that is React Navigation's light grey -- which on the night palette is a
            pale frame round the app and a flash of it between screens. `contentStyle` below
            covers the screen but not the container, so the container is told as well. */}
        <ThemeProvider value={navTheme(theme)}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: color.background },
            headerStyle: { backgroundColor: color.surface },
            headerTintColor: color.primary,
            headerTitleStyle: { fontFamily: INTER.bold, color: color.text, fontWeight: "700" },
          }}
        />
        </ThemeProvider>
        </OverlayHost>
      </SafeAreaProvider>
    </PhoneFrame>
  );
}

/**
 * React Navigation's own theme, in our colours.
 *
 * Only what the navigator itself paints: the container behind the screens, and the card and
 * border it uses for any chrome it draws. Everything a screen renders comes from `color`.
 */
function navTheme(theme: string) {
  const base = theme === "night" ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      background: color.background,
      card: color.surface,
      text: color.text,
      border: color.line,
      primary: color.primary,
    },
  };
}
