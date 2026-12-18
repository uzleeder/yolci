/**
 * The header's background: the theme's gradient with a soft band of light drifting slowly across
 * it, so the top of the screen is never quite still.
 *
 * What moves is a wide, almost invisible highlight, not the colours underneath. The drift is slow
 * (a little under half a minute end to end) and travels about a fifth of the screen, which reads
 * as light moving over a surface rather than as something sliding about. Only `transform` is
 * animated, so it runs on the native driver and costs the list below it nothing.
 *
 * It stops for anyone who has asked their phone to reduce motion, and it never takes touches.
 */
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { color } from "@/theme";

const TRAVEL = 13000;

export function HeaderWash() {
  const { width } = useWindowDimensions();
  const drift = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (alive) setStill(on);
    });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setStill);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (still) return;
    const leg = (toValue: number) =>
      Animated.timing(drift, {
        toValue,
        duration: TRAVEL,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([leg(1), leg(0)]));
    loop.start();
    return () => loop.stop();
  }, [still, drift]);

  const translateX = drift.interpolate({
    inputRange: [0, 1],
    outputRange: [-width * 0.2, width * 0.2],
  });

  return (
    <Animated.View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={[color.headerFrom, color.headerTo]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}>
        <LinearGradient
          colors={["transparent", "rgba(255,255,255,0.16)", "transparent"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: "absolute", top: 0, bottom: 0, left: -width * 0.3, width: width * 1.6 }}
        />
      </Animated.View>
    </Animated.View>
  );
}
