/** Contract version for app-owned tabs and batches. See docs/data-contract.md. */
export const SCHEMA_VERSION = "1";
export const SUPPORTED_BATCH_SCHEMA_VERSIONS: readonly string[] = ["1"];

export const TABS = {
  inventory: "Inventory",
  outfitLog: "Outfit Log",
  activity: "Activity",
  itemExtras: "Item Extras",
  settings: "Settings",
  batches: "Batches",
  candidates: "Candidates",
  insights: "Insights",
  current: "Current",
} as const;
export type TabKey = keyof typeof TABS;

/** Tabs the app creates if missing (never the existing ChatGPT tabs). */
export const APP_TABS: readonly TabKey[] = [
  "activity",
  "itemExtras",
  "settings",
  "batches",
  "candidates",
  "insights",
  "current",
];

export const AVAILABILITY = ["available", "reusable", "dirty", "unknown"] as const;
export type Availability = (typeof AVAILABILITY)[number];

export const AFTER_WEAR = ["dirty", "reusable", "unchanged"] as const;
export type AfterWear = (typeof AFTER_WEAR)[number];

export const SLOTS = ["top", "bottom", "layer", "footwear", "belt", "accessory"] as const;
export type Slot = (typeof SLOTS)[number];

/**
 * Socks and underwear are left out of the app entirely: never listed, tracked or put in
 * a fit. An item is left out when its Inventory category names them, when the garment
 * named at the start of its description is one, or when an old Item Extras row gave it
 * the retired "socks" slot.
 */
export const LEFT_OUT_CATEGORY = /\b(socks?|underwear|undergarments?|intimates|lingerie)\b/i;
export const LEFT_OUT_GARMENT =
  /\b(socks?|underwear|undershirts?|boxers|boxer[- ]briefs|briefs|bras?|panties|jockstraps?|undies)\b(?![\s-]*(sneakers?|shoes?|boots?|trainers?|liners?)\b)/i;
export const RETIRED_SLOTS: readonly string[] = ["socks"];

export const STYLE_BUCKETS = ["Safe", "Styled", "Wildcard"] as const;
export type StyleBucket = (typeof STYLE_BUCKETS)[number];

export const BATCH_STATUSES = ["draft", "ready", "failed", "withdrawn"] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

export const INSIGHT_KINDS = [
  "explicit_preference",
  "tentative_pattern",
  "statistic",
  "wardrobe_gap",
  "note",
] as const;
export type InsightKind = (typeof INSIGHT_KINDS)[number];

export const CONFIDENCE = ["low", "medium", "high"] as const;
export type Confidence = (typeof CONFIDENCE)[number];

export const EVENT_TYPES = [
  "availability_set",
  "worn",
  "washed",
  "combination_disliked",
  "combination_recent",
  "item_edited",
  "setting_changed",
  "undo",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const ACTORS = ["app", "chatgpt", "operator"] as const;
export type Actor = (typeof ACTORS)[number];

export const STOCK_MODES = ["single", "group"] as const;
export type StockMode = (typeof STOCK_MODES)[number];

export const AVAILABILITY_REASONS = [
  "reconciliation",
  "closet",
  "dismissed_item_dirty",
  "laundry_add",
  "last_clean_unit",
  "correction",
] as const;
export type AvailabilityReason = (typeof AVAILABILITY_REASONS)[number];

/* ---------------------------------------------------------------- columns */

/** Existing ChatGPT-owned Inventory tab: logical key -> header text in row 1. */
export const INVENTORY_HEADERS = {
  id: "Garment ID",
  category: "Category",
  description: "Description",
  fit: "Fit",
  stylePreference: "Style Preference",
  condition: "Condition",
  notes: "Notes",
  status: "Status",
  lastUpdated: "Last Updated",
  preferenceScore: "Preference Score",
  evidenceCount: "Evidence Count",
  confidence: "Confidence",
  reviewBand: "Review Band",
} as const;
export type InventoryField = keyof typeof INVENTORY_HEADERS;
export const INVENTORY_REQUIRED: readonly InventoryField[] = [
  "id",
  "category",
  "description",
  "fit",
  "stylePreference",
  "condition",
  "notes",
  "status",
  "lastUpdated",
];
/** Fields the app may edit. Garment ID and formula columns are never written. */
export const INVENTORY_EDITABLE = [
  "category",
  "description",
  "fit",
  "stylePreference",
  "condition",
  "notes",
  "status",
] as const;
export type InventoryEditableField = (typeof INVENTORY_EDITABLE)[number];

/** Existing Outfit Log tab, read best effort. */
export const OUTFIT_LOG_HEADERS = {
  outfitId: "Outfit ID",
  date: "Date",
  context: "Context",
  rating: "Rating",
  userReason: "User Reason",
  note: "Styling / Learning Note",
} as const;
/** Outfit Log columns that may contain garment IDs. */
export const OUTFIT_LOG_ITEM_HEADERS = ["Top", "Bottom", "Footwear", "Belt", "Layer"] as const;

export const ACTIVITY_COLUMNS = [
  "event_id",
  "operation_id",
  "schema_version",
  "recorded_at_utc",
  "occurred_at_utc",
  "local_date",
  "timezone",
  "actor",
  "event_type",
  "item_id",
  "quantity",
  "availability_after",
  "expected_event_id",
  "outfit_items",
  "outfit_ref",
  "batch_id",
  "reason",
  "reverses_operation_id",
  "payload",
] as const;
export type ActivityColumn = (typeof ACTIVITY_COLUMNS)[number];

export const ITEM_EXTRAS_COLUMNS = [
  "item_id",
  "stock_mode",
  "quantity",
  "after_wear",
  "slot",
  "art_type",
  "art_color",
  "photo_ref",
  "notes",
  "updated_at_utc",
  "updated_by",
] as const;
export type ItemExtrasColumn = (typeof ITEM_EXTRAS_COLUMNS)[number];

export const SETTINGS_COLUMNS = [
  "key",
  "value_json",
  "updated_at_utc",
  "updated_by",
  "reason",
  "schema_version",
] as const;
export type SettingsColumn = (typeof SETTINGS_COLUMNS)[number];

export const BATCH_COLUMNS = [
  "batch_id",
  "status",
  "schema_version",
  "intended_local_date",
  "timezone",
  "generated_at_utc",
  "expected_outfit_count",
  "expected_insight_count",
  "context_summary",
  "source",
  "failure_details",
] as const;
export type BatchColumn = (typeof BATCH_COLUMNS)[number];

export const CANDIDATE_COLUMNS = [
  "outfit_id",
  "batch_id",
  "style_bucket",
  "rank",
  "item_ids",
  "rationale",
  "substitutions_json",
  "gaps",
] as const;
export type CandidateColumn = (typeof CANDIDATE_COLUMNS)[number];

export const INSIGHT_COLUMNS = [
  "insight_id",
  "batch_id",
  "kind",
  "text",
  "evidence",
  "confidence",
  "generated_at_utc",
] as const;
export type InsightColumn = (typeof INSIGHT_COLUMNS)[number];

export const CURRENT_COLUMNS = [
  "item_id",
  "description",
  "category",
  "status",
  "availability",
  "dirty_units",
  "quantity",
  "last_changed_at_utc",
  "last_worn_local_date",
  "wears_since_tracking",
  "through_event_id",
  "derived_at_utc",
] as const;

export const APP_TAB_COLUMNS: Record<Exclude<TabKey, "inventory" | "outfitLog">, readonly string[]> = {
  activity: ACTIVITY_COLUMNS,
  itemExtras: ITEM_EXTRAS_COLUMNS,
  settings: SETTINGS_COLUMNS,
  batches: BATCH_COLUMNS,
  candidates: CANDIDATE_COLUMNS,
  insights: INSIGHT_COLUMNS,
  current: CURRENT_COLUMNS,
};

/* --------------------------------------------------------------- settings */

export const SETTING_KEYS = {
  schemaVersion: "contract.schema_version",
  trackingStartedAt: "tracking.started_at_utc",
  activeStatuses: "inventory.active_statuses",
  categorySlots: "inventory.category_slots",
  afterWearByCategory: "wear.after_wear_by_category",
  recentComboDays: "today.recent_combo_days",
  bucketDefinitions: "style.bucket_definitions",
  /** Set by "Sign out everywhere": the Worker's sign-in passes issued before this stop working. */
  sessionsValidAfter: "auth.sessions_valid_after",
} as const;

/** Category labels as used in the sheet's Inventory tab. Generic, not personal. */
export const DEFAULT_CATEGORY_SLOTS: Record<string, Slot> = {
  "Tops and jerseys": "top",
  "Shirts and button-downs": "top",
  "Sweaters, hoodies, jackets, and layers": "layer",
  Jeans: "bottom",
  "Pants and trousers": "bottom",
  Shorts: "bottom",
  "Suits and tailoring": "layer",
  Footwear: "footwear",
  Accessories: "accessory",
};

export const DEFAULT_AFTER_WEAR_BY_CATEGORY: Record<string, AfterWear> = {
  "Tops and jerseys": "dirty",
  "Shirts and button-downs": "dirty",
  Shorts: "dirty",
  "Sweaters, hoodies, jackets, and layers": "reusable",
  Jeans: "reusable",
  "Pants and trousers": "reusable",
  "Suits and tailoring": "reusable",
  Footwear: "unchanged",
  Accessories: "unchanged",
};

/** Used when an item has an explicit slot override, or its category is unmapped. */
export const SLOT_AFTER_WEAR: Record<Slot, AfterWear> = {
  top: "dirty",
  bottom: "reusable",
  layer: "reusable",
  footwear: "unchanged",
  belt: "unchanged",
  accessory: "unchanged",
};

export const DEFAULT_SETTINGS = {
  [SETTING_KEYS.activeStatuses]: ["Owned", "Testing", "Keep"] as string[],
  [SETTING_KEYS.categorySlots]: DEFAULT_CATEGORY_SLOTS,
  [SETTING_KEYS.afterWearByCategory]: DEFAULT_AFTER_WEAR_BY_CATEGORY,
  [SETTING_KEYS.recentComboDays]: 7,
} as const;

export const LIMITS = {
  textMax: 2000,
  payloadMax: 20000,
  opItemsMax: 400,
  outfitItemsMax: 12,
  recentEventsToClient: 600,
  /** Allowed clock skew for generated_at_utc in the future. */
  futureSkewMinutes: 10,
  /** intended_local_date may be this many days after the generation date… */
  intendedMaxDaysAfter: 2,
  /** …or this many days before it. */
  intendedMaxDaysBefore: 1,
} as const;
