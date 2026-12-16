import { LinearGradient } from "expo-linear-gradient";
import { Text, View } from "react-native";
import { color, space } from "@/theme";

/** A person's initial in a blue circle (no photos of other people are shown). */
export function Avatar({ name, size = 56 }: { name: string | null | undefined; size?: number }) {
  const letter = (name ?? "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <LinearGradient
      colors={[color.electric, color.primary]}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}
    >
      <Text style={{ color: color.white, fontWeight: "800", fontSize: size * 0.42 }}>{letter}</Text>
    </LinearGradient>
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
        <Text style={{ color: color.white, fontSize: 52, fontWeight: "900" }}>✓</Text>
      </LinearGradient>
    </View>
  );
}
