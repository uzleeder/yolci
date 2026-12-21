import { LinearGradient } from "expo-linear-gradient";
import { Image, Text, View } from "react-native";
import { color, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Yölçi's own portrait, shown for anyone who has not uploaded one of their own. */
const DEFAULT_FACE = require("../../assets/avatar.webp");

/**
 * Somebody's picture: their own if they have uploaded one, otherwise the house portrait.
 *
 * `name` is still taken, and still used -- as the image's description, so a screen reader says
 * whose face this is rather than "image".
 */
export function Avatar({ name, photo, size = 56 }: { photo?: string | null; name: string | null | undefined; size?: number }) {
  return (
    <Image
      alt={name ?? ""}
      accessibilityLabel={name ?? undefined}
      source={photo ? { uri: photo } : DEFAULT_FACE}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.ice }}
    />
  );
}

/** The big success tick of the confirmation screen. */
export function SuccessTick() {
  return (
    <View style={{ alignItems: "center", marginVertical: space.md }}>
      <LinearGradient
        colors={["#35C7B0", color.primary]}
        style={{ width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ fontFamily: INTER.bold, color: color.white, fontSize: 52, fontWeight: "900" }}>✓</Text>
      </LinearGradient>
    </View>
  );
}
