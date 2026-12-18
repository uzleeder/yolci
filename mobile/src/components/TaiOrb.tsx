import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, View } from "react-native";

/**
 * T-AI's orb: the one thing on the screen while the assistant is listening or thinking.
 *
 * It is built from plain Views and the Animated API, because the app carries no drawing library —
 * no SVG, no Skia, no Reanimated — and a bottom-of-the-market Android is the phone to beat. So the
 * dots themselves never animate: they are laid out once per ring, and only the nine ring
 * containers are animated, on the native driver (rotation, scale and opacity only). That is nine
 * animated nodes for ~200 dots, and no JavaScript runs per frame.
 *
 * The shape is a sphere seen flat: concentric rings of dots, each turning at its own speed, which
 * reads as the surface rolling. Colour runs cyan at the top to violet at the bottom, as in the
 * reference, by placing each dot's colour from its own angle rather than per ring.
 */
export type OrbState = "idle" | "listening" | "thinking";

const RINGS = 18;
/** Roughly the gap between neighbouring dots, in points. */
const SPACING = 5;
/** cyan → blue → violet → magenta, top to bottom. */
const STOPS = ["#67D4FF", "#3B82F6", "#8B5CF6", "#E056F5"];

function mix(a: string, b: string, k: number) {
  const n = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  const c = (i: number) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * k);
  return `rgb(${c(0)},${c(1)},${c(2)})`;
}

/** A colour from the gradient, `t` running 0 at the top of the orb to 1 at the bottom. */
function shade(t: number) {
  const span = 1 / (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(t / span));
  return mix(STOPS[i], STOPS[i + 1], (t - i * span) / span);
}

interface Ring {
  dots: { x: number; y: number; color: string; size: number; opacity: number }[];
}

/** Lay the rings out once: this is the only arithmetic the orb ever does. */
function build(size: number): Ring[] {
  const max = size / 2 - 4;
  const rings: Ring[] = [];
  for (let r = 0; r < RINGS; r++) {
    // sin() rather than an even step, so the rings crowd towards the edge the way the dots on a
    // sphere do when you look at it: that dense rim is what makes a flat ring of dots read as a
    // ball rather than a target.
    const radius = max * Math.sin(((r + 1) / RINGS) * (Math.PI / 2));
    const count = Math.max(3, Math.round((2 * Math.PI * radius) / SPACING));
    const rim = radius / max;
    const dots = [];
    for (let d = 0; d < count; d++) {
      const angle = (d / count) * Math.PI * 2 + r * 0.4;
      const y = Math.sin(angle) * radius;
      dots.push({
        x: Math.cos(angle) * radius,
        y,
        // Colour comes from where the dot sits on the orb as a whole, not from its place in its
        // own ring, so the gradient runs in bands down the ball instead of repeating per ring.
        color: shade((y / max + 1) / 2),
        size: 3.4 - rim * 0.9,
        opacity: 1 - rim * 0.25,
      });
    }
    rings.push({ dots });
  }
  return rings;
}

export function TaiOrb({ size = 280, state = "idle" }: { size?: number; state?: OrbState }) {
  const rings = useMemo(() => build(size), [size]);
  // One value per ring, each looping on its own clock, so the rings never line back up.
  const spin = useRef(rings.map(() => new Animated.Value(0))).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Listening is quick and awake; thinking churns; idle barely moves.
    const speed = state === "thinking" ? 1 : state === "listening" ? 2.2 : 4.5;
    const loops = spin.map((value, i) => {
      value.setValue(0);
      return Animated.loop(
        Animated.timing(value, {
          toValue: 1,
          duration: (speed + i * 0.45) * 1000 * 4,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
    });
    const breath = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: state === "listening" ? 900 : 2400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: state === "listening" ? 900 : 2400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loops.forEach((l) => l.start());
    breath.start();
    return () => {
      loops.forEach((l) => l.stop());
      breath.stop();
    };
  }, [state, spin, pulse]);

  const grow = state === "listening" ? 0.08 : 0.03;

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {/* A soft wash behind the dots, so the orb has some body rather than floating as specks. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: size * 0.82,
          height: size * 0.82,
          borderRadius: size,
          backgroundColor: "rgba(59,130,246,0.10)",
        }}
      />
      {rings.map((ring, r) => (
        <Animated.View
          key={r}
          pointerEvents="none"
          style={{
            position: "absolute",
            width: size,
            height: size,
            alignItems: "center",
            justifyContent: "center",
            transform: [
              {
                rotate: spin[r].interpolate({
                  inputRange: [0, 1],
                  // Alternate rings turn the other way: that counter-roll is what stops it looking
                  // like a flat disc spinning.
                  outputRange: r % 2 ? ["0deg", "-360deg"] : ["0deg", "360deg"],
                }),
              },
              {
                scale: pulse.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1 - grow * (r / RINGS), 1 + grow * ((r + 1) / RINGS)],
                }),
              },
            ],
          }}
        >
          {ring.dots.map((dot, d) => (
            <View
              key={d}
              style={{
                position: "absolute",
                left: size / 2 + dot.x - dot.size / 2,
                top: size / 2 + dot.y - dot.size / 2,
                width: dot.size,
                height: dot.size,
                borderRadius: dot.size / 2,
                backgroundColor: dot.color,
                opacity: dot.opacity,
              }}
            />
          ))}
        </Animated.View>
      ))}
    </View>
  );
}
