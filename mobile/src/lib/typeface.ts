/**
 * Inter: the typeface the design is set in, and the name of each of its two faces.
 *
 * React Native Web writes a font family onto every piece of text it renders, so inheritance never
 * reaches it: a style that does not name a family gets the system font, whatever the page around
 * it says. The family therefore has to be in the style itself, which is why it appears throughout
 * the app rather than once at the top.
 *
 * Two faces rather than one with a synthetic bold: a browser faking bold by smearing the regular
 * face is visibly not the same letterform, and at 32px with the design's tight letter spacing it
 * shows. Pick with `fontFor`, which follows the same weight the style asks for. The faces are
 * registered in app/_layout.tsx, where the app starts.
 */
import type { TextStyle } from "react-native";

export const INTER = { regular: "Inter", bold: "Inter-Bold" } as const;

/** The face that carries a given weight: bold from 600 up, regular below it. */
export function fontFor(weight: TextStyle["fontWeight"]): string {
  if (weight === "bold") return INTER.bold;
  const n = Number(weight);
  return Number.isFinite(n) && n >= 600 ? INTER.bold : INTER.regular;
}
