import { Exo2_800ExtraBold_Italic, useFonts } from "@expo-google-fonts/exo-2";
import { router, Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { OverlayHost } from "@/components/Overlay";
import { PhoneFrame } from "@/components/PhoneFrame";
import { AppProvider, useApp } from "@/lib/state";
import { color } from "@/theme";

export default function RootLayout() {
  useFonts({ Exo2_800ExtraBold_Italic }); // the "BOR" of the wordmark; text shows in the system font until loaded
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
        <StatusBar style={theme === "dark" ? "light" : "dark"} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: color.background },
            headerStyle: { backgroundColor: color.surface },
            headerTintColor: color.primary,
            headerTitleStyle: { color: color.text, fontWeight: "700" },
          }}
        />
        </OverlayHost>
      </SafeAreaProvider>
    </PhoneFrame>
  );
}
