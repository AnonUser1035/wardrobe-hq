/**
 * Garment illustration types.
 *
 * These are generic, original flat illustrations tinted from an item's text
 * description. They are never photos and never depict brand logos.
 */

export type ArtKind =
  | "tshirt"
  | "longsleeve"
  | "jersey"
  | "polo"
  | "buttondown"
  | "crewneck"
  | "quarterzip"
  | "fullzip"
  | "hoodie"
  | "jacket"
  | "blazer"
  | "jeans"
  | "pants"
  | "sweatpants"
  | "shorts"
  | "sneaker"
  | "runner"
  | "boot"
  | "dressshoe"
  | "socks"
  | "belt"
  | "accessory"
  | "unknown";

export type ArtPattern = "none" | "graphic" | "number" | "stripes" | "plaid";

export type ArtSleeve = "short" | "long" | "none";

export interface ArtSpec {
  kind: ArtKind;
  /** Main body colour, `#rrggbb`. */
  primary: string;
  /** Second tone: stripes/plaid/second panel for clothes, the sole for shoes, reverse side for belts, cuff band for socks. */
  secondary?: string;
  /** Small marks: logos, graphics, side marks, stitching. */
  accent?: string;
  /** Collar / cuff / waistband trim colour. */
  trim?: string;
  pattern?: ArtPattern;
  /** Sleeve length for tops (ignored for other kinds). */
  sleeve?: ArtSleeve;
  /** Jersey number, 1–3 digits, shown when pattern is "number". */
  number?: string;
}

export interface ArtInput {
  description: string;
  category: string;
  slot?: string | null;
  /** Optional override from the sheet (Item Extras): must be an ArtKind. */
  artType?: string | null;
  /** Optional override from the sheet: a `#rrggbb` hex or colour words. */
  artColor?: string | null;
}

export const ART_KINDS = [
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
  "jeans",
  "pants",
  "sweatpants",
  "shorts",
  "sneaker",
  "runner",
  "boot",
  "dressshoe",
  "socks",
  "belt",
  "accessory",
  "unknown",
] as const satisfies readonly ArtKind[];

export const ART_KIND_LABELS: Record<ArtKind, string> = {
  tshirt: "T-shirt",
  longsleeve: "Long-sleeve top",
  jersey: "Jersey",
  polo: "Polo",
  buttondown: "Button-down shirt",
  crewneck: "Crewneck / sweater",
  quarterzip: "Quarter-zip",
  fullzip: "Full-zip",
  hoodie: "Hoodie",
  jacket: "Jacket",
  blazer: "Blazer / suit jacket",
  jeans: "Jeans",
  pants: "Pants / trousers",
  sweatpants: "Sweatpants",
  shorts: "Shorts",
  sneaker: "Sneakers",
  runner: "Running shoes",
  boot: "Boots / lug-sole shoes",
  dressshoe: "Dress shoes",
  socks: "Socks",
  belt: "Belt",
  accessory: "Accessory",
  unknown: "Unknown",
};

export function isArtKind(value: unknown): value is ArtKind {
  return typeof value === "string" && (ART_KINDS as readonly string[]).includes(value);
}
