import { LinearGradient } from "expo-linear-gradient";
import { Image, Text, View } from "react-native";
import { color, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Other people are represented by initials. Only the account owner has a photo. */
export function Avatar({ name, photo, size = 56 }: { photo?: string | null; name: string | null | undefined; size?: number }) {
  if (photo) {
    return <Image alt="" source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  const letter = (name ?? "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <LinearGradient
      colors={[color.electric, color.primary]}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}
    >
      <Text style={{ fontFamily: INTER.bold, color: color.white, fontWeight: "800", fontSize: size * 0.42 }}>{letter}</Text>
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
        <Text style={{ fontFamily: INTER.bold, color: color.white, fontSize: 52, fontWeight: "900" }}>✓</Text>
      </LinearGradient>
    </View>
  );
}
