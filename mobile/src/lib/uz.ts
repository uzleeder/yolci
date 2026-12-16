/**
 * Uzbek Latin shown in the 2027 alphabet (law OʻRQ-1184: Oʻ Gʻ Sh Ch -> Ö Ğ Ş Ç, tutuq kept),
 * the same rules as the website (frontend/src/lib/uz-alphabet.ts) and the backend. Texts are
 * written in the current official spelling; EXPO_PUBLIC_UZ_ALPHABET=1995 keeps those letters.
 * Written without look-behind or \p{…} so it runs on every JavaScript engine React Native uses.
 */

export const UZ_ALPHABET: "2027" | "1995" = process.env.EXPO_PUBLIC_UZ_ALPHABET === "1995" ? "1995" : "2027";

const LETTER = "A-Za-zÀ-ɏЀ-ӿʻʼ";
const LOOKALIKE = /['’‘`´ʹ′]/;
const WORD = new RegExp(`[${LETTER}][${LETTER}0-9'’‘\`´ʹ′-]*`, "g");
const NEW: Record<string, string> = {
  "Oʻ": "Ö",
  "oʻ": "ö",
  "Gʻ": "Ğ",
  "gʻ": "ğ",
  SH: "Ş",
  Sh: "Ş",
  sh: "ş",
  CH: "Ç",
  Ch: "Ç",
  ch: "ç",
};
const NEW_RE = /Oʻ|oʻ|Gʻ|gʻ|SH|Sh|sh|CH|Ch|ch/g;
/** Uzbek Latin has no c (except in ch) and no w: such words are foreign names and keep their spelling. */
const FOREIGN = /[wW]|[cC](?![hH])/;

/** Inside one word: o'/g' + letter -> oʻ/gʻ; any other apostrophe between letters -> tutuq ʼ. */
function officialWord(word: string): string {
  let out = "";
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    const next = word[i + 1];
    if ((LOOKALIKE.test(ch) || ch === "ʻ" || ch === "ʼ") && i > 0 && next && /[A-Za-zÀ-ɏ]/.test(next)) {
      out += /[oOgG]/.test(word[i - 1]) ? "ʻ" : "ʼ";
    } else {
      out += ch;
    }
  }
  return out;
}

export function officialUz(text: string): string {
  return text.replace(WORD, officialWord);
}

export function newUzLetters(text: string): string {
  return text.replace(WORD, (w) => {
    const word = officialWord(w);
    return FOREIGN.test(word) ? word : word.replace(NEW_RE, (m) => NEW[m]);
  });
}

export function uzOut(text: string): string {
  return UZ_ALPHABET === "2027" ? newUzLetters(text) : officialUz(text);
}
