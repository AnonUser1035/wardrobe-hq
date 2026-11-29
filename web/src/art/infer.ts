import type { ArtInput, ArtKind, ArtPattern, ArtSleeve, ArtSpec } from "./types";
import { isArtKind } from "./types";
import {
  DENIM_BLUE,
  NEUTRAL_GRAY,
  colorDistance,
  contrastOn,
  isHex,
  luminance,
  mix,
  parseColorMentions,
  safeHex,
  shade,
  type ColorMention,
} from "./palette";

type Rule = readonly [ArtKind, RegExp];

const FOOTWEAR_WORDS =
  /\b(shoes?|sneakers?|low-tops?|high-tops?|trainers|boots?|timberlands?|loafers?|derby|derbies|brogues?|runners|cleats?|chukkas?|slides|sandals|footwear)\b/;

const FOOTWEAR_RULES: readonly Rule[] = [
  ["boot", /\b(boots?|timberlands?|chukkas?|lugs?|lug-sole|work shoes?|hiking)\b/],
  ["dressshoe", /\b(derby|derbies|loafers?|oxfords?|brogues?|dress shoes?|monk[- ]straps?|wingtips?)\b/],
  ["runner", /\b(running|runners?|trainers?|mesh|knit|athletic|training)\b/],
  ["sneaker", /\b(sneakers?|low-tops?|high-tops?|court|canvas|shoes?)\b/],
];

const BOTTOM_RULES: readonly Rule[] = [
  ["shorts", /\b(shorts|trunks|swim|swimming|boardshorts)\b/],
  ["jeans", /\b(jeans?|denim)\b/],
  ["sweatpants", /\b(sweatpants|joggers?|sweats|pajamas?|pyjamas?|lounge|sleep|track ?pants|trackpants)\b/],
  ["pants", /\b(pants|trousers|chinos?|slacks|cargos?)\b/],
];

const TOP_RULES: readonly Rule[] = [
  ["hoodie", /\b(hoodie|hoody|hooded sweatshirt|pullover hood)\b/],
  ["quarterzip", /\b(quarter[- ]?zip|half[- ]?zip|1\/4[- ]?zip|qtr[- ]zip)\b/],
  ["fullzip", /\b(full[- ]?zip|zip[- ]?up|track jacket)\b/],
  ["blazer", /\b(blazer|suit jacket|sport ?coat|suit coat|tuxedo jacket)\b/],
  ["jacket", /\b(jacket|parka|windbreaker|shell|coat|anorak|bomber|fleece|puffer|overcoat|layer)\b/],
  ["jersey", /\b(jersey|kit)\b/],
  ["polo", /\b(polo|rugby shirt)\b/],
  [
    "buttondown",
    /\b(button[- ]?downs?|button[- ]?ups?|dress shirt|oxford shirt|flannel|camp[- ]collar|hawaiian|overshirt|plaid shirt|linen shirt)\b/,
  ],
  ["crewneck", /\b(crew[- ]?neck|sweatshirt|sweater|pullover|cardigan|knit|jumper)\b/],
  ["longsleeve", /\b(long[- ]sleeves?|longsleeve)\b/],
];

const GENERIC_TOP = /\b(t-shirt|tshirt|tee|shirt|top|tank|sleeveless|singlet|henley)\b/;

function normalizeCategory(category: string): string {
  return category.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
}

function firstMatch(rules: readonly Rule[], text: string): ArtKind | null {
  for (const [kind, re] of rules) if (re.test(text)) return kind;
  return null;
}

function kindFromText(text: string, category: string): ArtKind | null {
  if (/\bsocks?\b/.test(text)) return "socks";
  if (/\bbelts?\b/.test(text)) return "belt";

  const isFootwearContext = FOOTWEAR_WORDS.test(text) || /foot|shoe/.test(category);
  if (isFootwearContext && !/\b(shirt|tee|jacket|pants|shorts|jeans|hoodie|sweater)\b/.test(text)) {
    return firstMatch(FOOTWEAR_RULES, text) ?? "sneaker";
  }

  // "denim jacket" / "denim shirt" are tops, not jeans.
  const denimTop = /\bdenim\b/.test(text) && /\b(jacket|shirt|vest|overshirt)\b/.test(text);
  const bottom = firstMatch(BOTTOM_RULES, text);
  if (bottom && !(bottom === "jeans" && denimTop)) return bottom;

  const top = firstMatch(TOP_RULES, text);
  if (top) return top;

  if (GENERIC_TOP.test(text)) {
    // A plain "shirt" in a shirts/button-downs category is a button-down; elsewhere a tee.
    if (/\bt-?shirt\b|\btee\b/.test(text)) return "tshirt";
    if (/\bshirt\b/.test(text) && /button|dress shirt|^shirts\b/.test(category)) return "buttondown";
    return "tshirt";
  }
  return null;
}

function kindFromCategory(category: string, slot: string | null | undefined): ArtKind | null {
  const c = category;
  if (!c) return null;
  if (/foot|shoe|sneaker/.test(c)) return "sneaker";
  if (/\bjean|denim/.test(c)) return "jeans";
  if (/\bshort/.test(c)) return "shorts";
  if (/\bsweatpant|jogger|lounge/.test(c)) return "sweatpants";
  if (/\bpant|trouser|chino/.test(c)) return "pants";
  if (/suit|tailor/.test(c)) return slot === "bottom" ? "pants" : "blazer";
  if (/\bsock/.test(c)) return "socks";
  if (/\bbelt/.test(c)) return "belt";
  if (/hoodie|sweater|jacket|layer|outer|coat|knit/.test(c)) return slot === "layer" ? "jacket" : "crewneck";
  if (/t-?shirt|\btee|\btop|jersey/.test(c)) return "tshirt";
  if (/button|shirt/.test(c)) return "buttondown";
  return null;
}

function kindFromSlot(slot: string | null | undefined): ArtKind | null {
  switch ((slot ?? "").toLowerCase()) {
    case "top":
      return "tshirt";
    case "bottom":
      return "pants";
    case "layer":
      return "jacket";
    case "footwear":
      return "sneaker";
    case "socks":
      return "socks";
    case "belt":
      return "belt";
    case "accessory":
      return "accessory";
    default:
      return null;
  }
}

/** The part of a description before qualifying clauses ("…; matches X", "… with blue logo"). */
function headClause(text: string): string {
  return text.split(/;|\bwith\b|\bwithout\b|\bmatches\b|\bfeaturing\b/)[0] ?? text;
}

export function inferKind(input: ArtInput): ArtKind {
  if (isArtKind(input.artType)) return input.artType;
  const desc = (input.description ?? "").toLowerCase().replace(/[“”"]/g, " ");
  const category = normalizeCategory(input.category ?? "");
  return (
    kindFromText(headClause(desc), category) ??
    kindFromText(desc, category) ??
    kindFromCategory(category, input.slot) ??
    kindFromSlot(input.slot) ??
    "unknown"
  );
}

const TOP_KINDS: ReadonlySet<ArtKind> = new Set([
  "tshirt",
  "longsleeve",
  "jersey",
  "polo",
  "buttondown",
  "crewneck",
  "quarterzip",
  "fullzip",
  "hoodie",
  "jacket",
  "blazer",
]);
const SHOE_KINDS: ReadonlySet<ArtKind> = new Set(["sneaker", "runner", "boot", "dressshoe"]);

function inferSleeve(kind: ArtKind, desc: string): ArtSleeve | undefined {
  if (!TOP_KINDS.has(kind)) return undefined;
  if (/\b(sleeveless|tank|singlet|muscle)\b/.test(desc)) return "none";
  if (kind === "jersey" && /\bbasketball\b/.test(desc)) return "none";
  if (/\bshort[- ]sleeved?\b|\bcamp[- ]collar\b|\bhawaiian\b/.test(desc)) return "short";
  if (/\blong[- ]sleeved?\b/.test(desc)) return "long";
  switch (kind) {
    case "tshirt":
    case "jersey":
    case "polo":
      return "short";
    default:
      return "long";
  }
}

function inferPattern(kind: ArtKind, desc: string, number: string | undefined): ArtPattern {
  if (/\b(plaid|tartan|flannel|gingham|buffalo check)\b/.test(desc)) return "plaid";
  const stripeHits = desc.match(/\b\S*stripe[sd]?\b(\s+\S+)?/g) ?? [];
  const realStripes = stripeHits.some(
    (hit) => !/stripe[sd]?\s+(waistband|collar|cuffs?|trim|sleeves?|soles?|laces|socks?)\b/.test(hit),
  );
  if (realStripes) return "stripes";
  if (number) return "number";
  if (/\b(graphic|graphics|print|printed|hawaiian|floral|illustrated|map|camo|tie-dye|artwork|quote|lettering)\b/.test(desc))
    return "graphic";
  if (kind === "jersey") return "number";
  return "none";
}

const DEFAULT_SOLES: Partial<Record<ArtKind, string>> = {
  sneaker: "#f3f1ea",
  runner: "#f3f1ea",
};

/** Two named colours closer than this are treated as one ambiguous colour ("stone/khaki"). */
const BLEND_DISTANCE = 150;

function pickColors(kind: ArtKind, mentions: ColorMention[], pattern: ArtPattern) {
  const main = mentions.filter((m) => m.role === "main");
  const sole = mentions.find((m) => m.role === "sole");
  const trim = mentions.find((m) => m.role === "trim");
  const details = mentions.filter((m) => m.role === "detail");
  const first = main[0] ?? mentions[0];

  const denim = (m: ColorMention | undefined) =>
    m && kind === "jeans" && (m.word === "blue" || m.word === "denim") ? DENIM_BLUE : m?.hex;

  let primary = denim(first) ?? (kind === "jeans" ? DENIM_BLUE : NEUTRAL_GRAY);
  let secondary: string | undefined;
  let accent: string | undefined = details[0]?.hex;
  if (first?.striped) {
    // "Blue-striped shirt": light base, stripes in the named colour.
    const c = first.hex;
    if (luminance(c) < 0.45) {
      primary = mix(c, "#ffffff", 0.84);
      secondary = c;
    } else {
      primary = c;
      secondary = shade(c, -0.32);
    }
  }

  let secondMain = main.find((m) => m !== first);
  const needsSecond = pattern === "stripes" || pattern === "plaid";
  if (secondMain && !first?.striped && !needsSecond && colorDistance(primary, secondMain.hex) < BLEND_DISTANCE) {
    // "Silver/light-gray", "dark navy/black": one ambiguous colour, not two tones.
    primary = mix(primary, secondMain.hex, 0.4);
    secondMain = undefined;
  }
  if (SHOE_KINDS.has(kind)) {
    secondary = sole?.hex ?? DEFAULT_SOLES[kind];
    if (!accent && secondMain) accent = secondMain.hex;
  } else if (!secondary) {
    secondary = secondMain ? denim(secondMain) : undefined;
    // "…with red, gray, and white chest stripes": use a second detail colour for the stripes.
    if (!secondary && pattern === "stripes" && details[1]) secondary = details[1].hex;
  }

  return { primary, secondary, accent, trim: trim?.hex };
}

export function inferArt(input: ArtInput): ArtSpec {
  const description = input.description ?? "";
  const desc = description.toLowerCase().replace(/[“”"]/g, " ");
  const kind = inferKind(input);
  const mentions = parseColorMentions(description);

  const numberMatch = desc.match(/#\s?(\d{1,3})\b/);
  const number = numberMatch?.[1];
  // A graphic only on the back isn't visible in a front view.
  const frontDesc = desc.replace(/\b(large |small )?(embroidered |distressed |printed )?back (graphic|print|lettering|design)s?\b|\b(graphic|print|lettering|design)s? on (the )?back\b/g, " ");
  let pattern = inferPattern(kind, frontDesc, number);
  if (mentions[0]?.striped && pattern === "none") pattern = "stripes";
  const { primary, secondary, accent: detailAccent, trim } = pickColors(kind, mentions, pattern);
  let accent = detailAccent;
  if (!accent && TOP_KINDS.has(kind) && pattern === "none" && /\b(logo|emblem|crest|patch|badge|seal|monogram|embroidered)\b/.test(desc)) {
    accent = contrastOn(primary);
  }

  const spec: ArtSpec = { kind, primary: safeHex(primary), pattern };
  if (secondary) spec.secondary = safeHex(secondary);
  if (accent) spec.accent = safeHex(accent);
  if (trim) spec.trim = safeHex(trim);
  const sleeve = inferSleeve(kind, desc);
  if (sleeve) spec.sleeve = sleeve;
  if (number && (kind === "jersey" || pattern === "number")) spec.number = number;

  // Sheet override for colour: a hex, or colour words ("forest green", "navy/white").
  const override = input.artColor?.trim();
  if (override) {
    if (isHex(override) || /^#[0-9a-f]{3}$/i.test(override)) {
      spec.primary = safeHex(override, spec.primary);
    } else {
      const words = parseColorMentions(override);
      if (words[0]) spec.primary = safeHex(words[0].hex, spec.primary);
      if (words[1] && !SHOE_KINDS.has(kind)) spec.secondary = safeHex(words[1].hex);
    }
  }
  return spec;
}
