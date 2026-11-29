/**
 * Colour words → hex, plus a small parser that finds colour mentions in a
 * garment description and guesses what each colour is for (main body, sole,
 * trim, or a small detail such as a logo).
 */

export const NEUTRAL_GRAY = "#8e9297";
export const DENIM_BLUE = "#3d5f8f";

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function isHex(value: unknown): value is string {
  return typeof value === "string" && HEX_RE.test(value);
}

/** Returns a lower-case `#rrggbb` if valid, else the fallback. */
export function safeHex(value: unknown, fallback: string = NEUTRAL_GRAY): string {
  if (isHex(value)) return value.toLowerCase();
  if (typeof value === "string" && /^#[0-9a-f]{3}$/i.test(value)) {
    const [, r, g, b] = value.toLowerCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return isHex(fallback) ? fallback.toLowerCase() : NEUTRAL_GRAY;
}

function toRgb(hex: string): [number, number, number] {
  const h = safeHex(hex).slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function toHex(rgb: [number, number, number]): string {
  return (
    "#" +
    rgb
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

/** Linear mix of two colours; t = 0 → a, t = 1 → b. */
export function mix(a: string, b: string, t: number): string {
  const ra = toRgb(a);
  const rb = toRgb(b);
  return toHex([ra[0] + (rb[0] - ra[0]) * t, ra[1] + (rb[1] - ra[1]) * t, ra[2] + (rb[2] - ra[2]) * t]);
}

/** amount > 0 lightens toward white, amount < 0 darkens toward black. Range -1..1. */
export function shade(hex: string, amount: number): string {
  const t = Math.max(-1, Math.min(1, amount));
  return t >= 0 ? mix(hex, "#ffffff", t) : mix(hex, "#000000", -t);
}

/** Relative luminance 0..1 (sRGB). */
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Outline colour that stays visible on both light and dark backgrounds. */
export function outlineFor(hex: string): string {
  const l = luminance(hex);
  if (l < 0.03) return shade(hex, 0.42);
  if (l < 0.1) return shade(hex, -0.55);
  return shade(hex, -0.42);
}

/** Euclidean RGB distance, 0..~441. */
export function colorDistance(a: string, b: string): number {
  const x = toRgb(a);
  const y = toRgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** Colour for small marks drawn on top of a garment of colour `hex`. */
export function contrastOn(hex: string): string {
  return luminance(hex) > 0.35 ? "#2f3a48" : "#ece8dd";
}

const COLORS: Record<string, string> = {
  // neutrals
  black: "#232427",
  jet: "#1d1e21",
  white: "#f7f7f3",
  "off-white": "#ece8dc",
  offwhite: "#ece8dc",
  ivory: "#f1ecda",
  cream: "#efe5cc",
  ecru: "#e8dfc8",
  bone: "#e6dfcf",
  gray: NEUTRAL_GRAY,
  grey: NEUTRAL_GRAY,
  heather: "#a6a9ad",
  charcoal: "#3b3e43",
  graphite: "#45484d",
  silver: "#c5c9ce",
  ash: "#b3b5b7",
  slate: "#5d6873",
  steel: "#5a7186",
  "light-gray": "#c9ccd0",
  "light-grey": "#c9ccd0",
  "medium-gray": "#8a8e93",
  "medium-grey": "#8a8e93",
  "mid-gray": "#8a8e93",
  "dark-gray": "#4a4d52",
  "dark-grey": "#4a4d52",
  "dark-charcoal": "#2b2d31",
  // blues
  navy: "#1f2c4c",
  "navy-blue": "#1f2c4c",
  "dark-navy": "#172238",
  blue: "#2f64b4",
  "light-blue": "#9fc5e8",
  "pale-blue": "#c5dcf0",
  "dark-blue": "#1f3e78",
  "royal-blue": "#2a4fb0",
  royal: "#2a4fb0",
  cobalt: "#1f4fa8",
  sky: "#8fc1ea",
  "sky-blue": "#8fc1ea",
  indigo: "#2d3a7a",
  "blue-gray": "#687d93",
  "blue-grey": "#687d93",
  "gray-blue": "#687d93",
  "light-wash": "#93b4d8",
  "medium-wash": "#4f72a0",
  "mid-wash": "#4f72a0",
  "dark-wash": "#24385a",
  // greens
  green: "#2f7d48",
  "dark-green": "#1f4d33",
  forest: "#24553a",
  "forest-green": "#24553a",
  "hunter-green": "#24503a",
  emerald: "#1f8a5a",
  olive: "#6c6a3a",
  "olive-green": "#6c6a3a",
  army: "#5b6142",
  sage: "#a3b49a",
  mint: "#b4e3c9",
  "mint-green": "#a9dcc0",
  lime: "#a6cf3d",
  "green-gray": "#7e9283",
  "green-grey": "#7e9283",
  "gray-green": "#7e9283",
  teal: "#1f8686",
  "dark-teal": "#175d60",
  "bright-teal": "#17b5b5",
  turquoise: "#2bb3b0",
  aqua: "#5ccfd0",
  // reds & pinks
  red: "#c23a2e",
  "bright-red": "#e0322b",
  "dark-red": "#8a1f22",
  crimson: "#a61e2d",
  scarlet: "#d1322a",
  cardinal: "#a3202f",
  maroon: "#6c1f2c",
  burgundy: "#6a1d30",
  wine: "#5f1b2a",
  oxblood: "#5a1a1f",
  coral: "#ef7a63",
  salmon: "#f19b85",
  pink: "#f0a7b9",
  "light-pink": "#f6cbd6",
  "hot-pink": "#e34f8c",
  rose: "#d77a8f",
  magenta: "#c2307e",
  // purples
  purple: "#5c3b8c",
  violet: "#6a46a8",
  lavender: "#b9a8db",
  lilac: "#c8b2dc",
  plum: "#5c2f52",
  // yellows & oranges
  yellow: "#f1cf47",
  "pale-yellow": "#f3e7a5",
  mustard: "#c9a227",
  gold: "#c9a43a",
  orange: "#e7823a",
  "burnt-orange": "#c2581f",
  rust: "#a9502c",
  peach: "#f4b99a",
  // browns & tans
  brown: "#6b4529",
  "dark-brown": "#47301f",
  "light-brown": "#9c7452",
  chocolate: "#4a2f1f",
  cognac: "#9a5a2c",
  camel: "#bf8f55",
  tan: "#c8a67c",
  beige: "#d8c6a6",
  "light-beige": "#e7dcc5",
  khaki: "#bfae86",
  sand: "#d3c39f",
  stone: "#b7ae9a",
  taupe: "#8f8273",
  oatmeal: "#d9cdb4",
  gum: "#c48a4b",
};

const MODIFIERS = new Set(["very", "dark", "light", "pale", "bright", "medium", "mid", "deep", "dusty", "muted", "faded", "washed"]);
const STRIPED_SUFFIX = new Set(["striped", "stripe", "stripes"]);

function applyModifiers(hex: string, mods: string[]): string {
  let out = hex;
  const has = (m: string) => mods.includes(m);
  if (has("dark")) out = shade(out, -0.38);
  if (has("deep")) out = shade(out, -0.25);
  if (has("light")) out = shade(out, 0.45);
  if (has("pale")) out = shade(out, has("very") ? 0.78 : 0.6);
  if (has("dusty") || has("muted") || has("faded") || has("washed")) out = mix(out, NEUTRAL_GRAY, 0.3);
  return out;
}

/** Look up one colour phrase such as "dark-green", "blue-gray", "very pale mint". */
export function colorFromWords(phrase: string): string | null {
  const key = phrase.trim().toLowerCase().replace(/\s+/g, "-");
  if (!key) return null;
  if (COLORS[key]) return COLORS[key]!;
  const parts = key.split("-").filter(Boolean);
  const mods: string[] = [];
  while (parts.length > 1 && MODIFIERS.has(parts[0]!)) mods.push(parts.shift()!);
  if (parts.length === 0) return null;
  const joined = parts.join("-");
  const modJoined = mods.length ? `${mods[mods.length - 1]}-${joined}` : "";
  if (modJoined && COLORS[modJoined]) return applyModifiers(COLORS[modJoined]!, mods.slice(0, -1));
  if (COLORS[joined]) return applyModifiers(COLORS[joined]!, mods);
  if (parts.length === 2 && COLORS[parts[0]!] && COLORS[parts[1]!]) {
    return applyModifiers(mix(COLORS[parts[0]!]!, COLORS[parts[1]!]!, 0.5), mods);
  }
  return null;
}

export type ColorRole = "main" | "sole" | "trim" | "detail";

export interface ColorMention {
  hex: string;
  /** Normalised colour phrase, e.g. "dark-green". */
  word: string;
  /** Index of the token in the description. */
  index: number;
  role: ColorRole;
  /** True for "<colour>-striped": the colour belongs to the stripes. */
  striped: boolean;
}

const SOLE_NOUNS = new Set(["sole", "soles", "outsole", "outsoles", "midsole", "midsoles"]);
const TRIM_NOUNS = new Set(["collar", "collars", "trim", "trims", "cuffs", "cuff", "bands", "band", "waistband", "piping", "hem", "placket", "lining", "ribbing"]);
const DETAIL_NOUNS = new Set([
  "logo", "logos", "swoosh", "swooshes", "lettering", "letters", "emblem", "emblems", "graphic", "graphics",
  "panels", "panel", "accents", "accent", "stripes", "stripe", "seal", "detail", "details", "crest", "print",
  "text", "pockets", "pocket", "mark", "marks", "laces", "stitching", "patch", "design", "wordmark", "number",
  "numbers", "script", "check", "tab", "tabs", "badge",
]);
const GARMENT_NOUNS = new Set([
  "t-shirt", "tshirt", "tee", "tees", "shirt", "top", "polo", "jersey", "button-down", "button-up", "sweater",
  "sweatshirt", "crewneck", "crew-neck", "hoodie", "quarter-zip", "half-zip", "full-zip", "zip-up", "jacket",
  "parka", "coat", "blazer", "layer", "jeans", "denim", "pants", "trousers", "chinos", "sweatpants", "joggers",
  "shorts", "sneakers", "sneaker", "shoes", "shoe", "low-tops", "low-top", "high-tops", "boots", "boot", "socks",
  "belt", "flannel", "cardigan", "pullover", "vest", "tank", "windbreaker", "trainers", "runners", "loafers",
]);
const STOP_WORDS = new Set(["with", "without", "featuring", "plus"]);
const CONJUNCTIONS = new Set(["and", "or", "&"]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[“”"‘’'…`]/g, " ")
    .replace(/&/g, " and ")
    .split(/[\s,;:()/|+.!?]+/)
    .map((t) => t.replace(/^-+|-+$/g, ""))
    .filter(Boolean);
}

interface TokenColor {
  hex: string;
  word: string;
  striped: boolean;
}

/** Colours contained in a single token (a token may hold "navy-and-teal"). */
function colorsInToken(token: string): TokenColor[] {
  const pieces = token.split(/-and-|-or-/);
  const out: TokenColor[] = [];
  for (const piece of pieces) {
    let parts = piece.split("-").filter(Boolean);
    let striped = false;
    if (parts.length > 1 && STRIPED_SUFFIX.has(parts[parts.length - 1]!)) {
      striped = true;
      parts = parts.slice(0, -1);
    }
    const phrase = parts.join("-");
    if (!phrase || MODIFIERS.has(phrase)) continue;
    const hex = colorFromWords(phrase);
    if (hex) out.push({ hex, word: phrase, striped });
  }
  return out;
}

function isPureModifier(token: string): boolean {
  return token.split("-").every((p) => MODIFIERS.has(p));
}

function lookaheadRole(tokens: string[], from: number): ColorRole {
  let counted = 0;
  for (let j = from; j < tokens.length && counted < 3; j++) {
    const t = tokens[j]!;
    if (CONJUNCTIONS.has(t) || isPureModifier(t) || colorsInToken(t).length > 0) continue;
    if (STOP_WORDS.has(t) || GARMENT_NOUNS.has(t)) return "main";
    if (SOLE_NOUNS.has(t)) return "sole";
    if (TRIM_NOUNS.has(t)) return "trim";
    if (DETAIL_NOUNS.has(t)) return "detail";
    counted++;
  }
  return "main";
}

/**
 * Find colour mentions in order. The first run of colours (e.g. "Silver/light-gray")
 * is always the main body colour; later colours get a role from the nouns that
 * follow them ("gum sole", "blue logo", "white collar").
 */
export function parseColorMentions(text: string): ColorMention[] {
  const tokens = tokenize(text);
  const mentions: ColorMention[] = [];
  let pendingMods: string[] = [];
  let leadingChainOpen = true;
  let seenAny = false;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (isPureModifier(tok)) {
      pendingMods.push(...tok.split("-"));
      continue;
    }
    let found = colorsInToken(tok);
    // "forest green", "royal blue": two tokens naming one colour.
    const next = tokens[i + 1];
    if (found.length === 1 && next && !found[0]!.striped && COLORS[`${tok}-${next}`]) {
      found = [{ hex: COLORS[`${tok}-${next}`]!, word: `${tok}-${next}`, striped: false }];
      i++;
    }
    if (found.length > 0 && pendingMods.length > 0) {
      const mods = pendingMods;
      found = found.map((f, k) => {
        if (k > 0) return f;
        const word = [...mods, f.word].join("-");
        return { ...f, word, hex: colorFromWords(word) ?? applyModifiers(f.hex, mods) };
      });
    } else if (found.length === 0 && pendingMods.length > 0) {
      // "light wash" → light-wash denim.
      const combined = colorFromWords([...pendingMods, tok].join("-"));
      if (combined) {
        found = [{ hex: combined, word: [...pendingMods, tok].join("-"), striped: false }];
      } else if (pendingMods.includes("dark")) {
        // "Dark Lion King tee", "dark trim", "dark plaid": a bare "dark" still names a colour.
        const role: ColorRole = leadingChainOpen ? "main" : lookaheadRole(tokens, i);
        mentions.push({ hex: COLORS["dark-charcoal"]!, word: "dark", index: i - 1, role, striped: false });
        seenAny = true;
      }
    }
    pendingMods = [];

    if (found.length === 0) {
      if (seenAny && !CONJUNCTIONS.has(tok)) leadingChainOpen = false;
      continue;
    }
    const role: ColorRole = leadingChainOpen ? "main" : lookaheadRole(tokens, i + 1);
    for (const f of found) mentions.push({ hex: f.hex, word: f.word, index: i, role, striped: f.striped });
    seenAny = true;
  }
  return mentions;
}

/** Hex colours mentioned in `text`, in order of appearance (first = primary). */
export function parseColors(text: string): string[] {
  return parseColorMentions(text).map((m) => m.hex);
}
