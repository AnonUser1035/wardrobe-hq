import { inferKind, parseColorMentions, type ArtKind } from "./art/index.ts";
import { localDateIn, type Availability, type AfterWear, type ClientItem, type StyleBucket } from "@wardrobe/shared";

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function deviceLocalDate(): string {
  return localDateIn(deviceTimezone());
}

export const AVAILABILITY_LABEL: Record<Availability, string> = {
  available: "Clean",
  reusable: "Worn, still OK",
  dirty: "Dirty",
  unknown: "Unconfirmed",
};

export const AFTER_WEAR_LABEL: Record<AfterWear, string> = {
  dirty: "To laundry",
  reusable: "Can rewear",
  unchanged: "No change",
};

export const BUCKET_BLURB: Record<StyleBucket, string> = {
  Safe: "Safe",
  Styled: "Styled",
  Wildcard: "Wildcard",
};

/** "Sat, Nov 29" from YYYY-MM-DD (no timezone shift). */
export function formatLocalDate(d: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });
}

export function formatInstant(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  return new Date(t).toLocaleString(undefined, opts);
}

export function formatTime(iso: string): string {
  return formatInstant(iso, { hour: "numeric", minute: "2-digit" });
}

export function relativeAgo(ms: number, now = Date.now()): string {
  const s = Math.round((now - ms) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function itemName(item: Pick<ClientItem, "description" | "id"> | undefined, fallbackId?: string): string {
  if (!item) return fallbackId ?? "Unknown item";
  return item.description || item.id;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function availabilityText(item: ClientItem): string {
  const s = item.state;
  if (!s.active) return `Not active (${item.status || "no status"})`;
  if (s.stockMode === "group") {
    const units = s.dirtyUnits > 0 ? ` · ${s.dirtyUnits} in laundry` : "";
    const qty = s.quantity === null ? "" : ` of ${s.quantity}`;
    if (s.availability === "dirty") return `None clean${units}`;
    if (s.availability === "unknown") return `Unconfirmed${units}`;
    return `Some clean${qty ? units || ` (${s.quantity} total)` : units}`;
  }
  return AVAILABILITY_LABEL[s.availability];
}

/** The owner sees availability as binary: available, or not. */
export function isAvailable(item: ClientItem): boolean {
  return item.state.active && (item.state.availability === "available" || item.state.availability === "reusable");
}

export function availabilityWord(item: ClientItem): string {
  if (!item.state.active) return "Retired";
  if (isAvailable(item)) return "Available";
  if (item.state.availability === "unknown") return "Not confirmed";
  return "In the wash";
}

/** Short garment name for tight spaces: drops parentheticals and anything after ; or , */
export function shortName(item: Pick<ClientItem, "description" | "id"> | undefined, fallbackId?: string): string {
  const d = (item?.description ?? "").replace(/\([^)]*\)/g, "").split(/[;,]/)[0]!.trim();
  return d || item?.id || fallbackId || "Item";
}

const KIND_SHORT: Partial<Record<ArtKind, string>> = {
  tshirt: "tee",
  longsleeve: "long-sleeve",
  jersey: "jersey",
  polo: "polo",
  buttondown: "shirt",
  crewneck: "sweater",
  quarterzip: "quarter-zip",
  fullzip: "full-zip",
  hoodie: "hoodie",
  jacket: "jacket",
  blazer: "blazer",
  jeans: "jeans",
  pants: "pants",
  sweatpants: "sweats",
  shorts: "shorts",
  sneaker: "sneakers",
  runner: "runners",
  boot: "boots",
  dressshoe: "shoes",
  socks: "socks",
  belt: "belt",
};

/** Two-word label for tight spaces: main colour + garment type, e.g. "Navy hoodie". */
export function pieceLabel(item: ClientItem | undefined, fallbackId?: string): string {
  if (!item) return fallbackId ?? "Item";
  const kind = inferKind({ description: item.description, category: item.category, slot: item.state.slot, artType: item.extras?.artType ?? null });
  const noun = KIND_SHORT[kind];
  if (!noun) return shortName(item);
  const colour = parseColorMentions(item.description).find((m) => m.role === "main")?.word;
  const text = colour ? `${colour} ${noun}` : noun;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
