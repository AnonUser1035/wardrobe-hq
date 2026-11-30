import { z } from "zod";
import {
  ACTORS,
  AFTER_WEAR,
  AVAILABILITY,
  AVAILABILITY_REASONS,
  BATCH_STATUSES,
  CONFIDENCE,
  EVENT_TYPES,
  INSIGHT_KINDS,
  INVENTORY_EDITABLE,
  LIMITS,
  SCHEMA_VERSION,
  SETTING_KEYS,
  SLOTS,
  STOCK_MODES,
  STYLE_BUCKETS,
} from "./constants.ts";

/* ------------------------------------------------------------ primitives */

export const IsoUtc = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z$/, "ISO-8601 UTC timestamp ending in Z");
export const LocalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
export const Timezone = z.string().min(1).max(64).describe("IANA timezone, e.g. America/New_York");
/** Permanent garment ID. Opaque: never renumbered, prefix never interpreted. */
export const ItemId = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._#-]*$/, "letters, digits and . _ # - only");
export const OperationId = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "UUID");
const ShortText = z.string().max(LIMITS.textMax);
const Qty = z.number().int().min(1).max(999);

/* ------------------------------------------------- operation requests (API) */

const OpBase = {
  operationId: OperationId,
  occurredAtUtc: IsoUtc,
  localDate: LocalDate,
  timezone: Timezone,
};

const OutfitContext = {
  outfitRef: z.string().max(120).optional(),
  batchId: z.string().max(120).optional(),
};

export const SetAvailabilityOp = z.object({
  type: z.literal("set_availability"),
  ...OpBase,
  ...OutfitContext,
  reason: z.enum(AVAILABILITY_REASONS),
  outfitItems: z.array(ItemId).max(LIMITS.outfitItemsMax).optional(),
  items: z
    .array(
      z.object({
        itemId: ItemId,
        availability: z.enum(AVAILABILITY),
        /** Grouped items only: number of units this applies to. Omit to set the whole group's state. */
        quantity: Qty.optional(),
        /** Optional stale-state check: newest availability event the phone saw. */
        expectedEventId: z.string().max(80).nullable().optional(),
      }),
    )
    .min(1)
    .max(LIMITS.opItemsMax),
});

export const WearOp = z.object({
  type: z.literal("wear"),
  ...OpBase,
  ...OutfitContext,
  items: z
    .array(z.object({ itemId: ItemId, after: z.enum(AFTER_WEAR), quantity: Qty.optional() }))
    .min(1)
    .max(LIMITS.outfitItemsMax),
  swaps: z
    .array(
      z.object({
        from: ItemId,
        to: ItemId,
        source: z.enum(["substitution", "candidate", "manual"]),
      }),
    )
    .max(LIMITS.outfitItemsMax)
    .optional(),
});

export const WashOp = z.object({
  type: z.literal("wash"),
  ...OpBase,
  items: z
    .array(
      z.object({
        itemId: ItemId,
        /** The event that made the item dirty, as shown on the laundry screen. */
        expectedEventId: z.string().min(1).max(80),
        /** Grouped items only. Omit to restore every dirty unit. */
        quantity: Qty.optional(),
      }),
    )
    .min(1)
    .max(LIMITS.opItemsMax),
});

export const CombinationOp = z.object({
  type: z.literal("combination_feedback"),
  ...OpBase,
  ...OutfitContext,
  kind: z.enum(["disliked", "recent"]),
  outfitItems: z.array(ItemId).min(1).max(LIMITS.outfitItemsMax),
  note: z.string().max(500).optional(),
});

export const EditItemOp = z.object({
  type: z.literal("edit_item"),
  ...OpBase,
  itemId: ItemId,
  changes: z
    .partialRecord(z.enum(INVENTORY_EDITABLE), z.object({ from: ShortText, to: ShortText }))
    .refine((c) => Object.keys(c).length > 0, "at least one change"),
});

export const ExtrasValues = z.object({
  stock_mode: z.enum(STOCK_MODES).optional(),
  quantity: z.number().int().min(1).max(999).nullable().optional(),
  after_wear: z.enum(AFTER_WEAR).nullable().optional(),
  slot: z.enum(SLOTS).nullable().optional(),
  art_type: z.string().max(40).nullable().optional(),
  art_color: z.string().max(40).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});
export type ExtrasValues = z.infer<typeof ExtrasValues>;

export const UpdateExtrasOp = z.object({
  type: z.literal("update_extras"),
  ...OpBase,
  itemId: ItemId,
  values: ExtrasValues,
  /** updated_at_utc of the Item Extras row the phone saw, or null if it saw none. */
  expectedUpdatedAt: z.string().max(40).nullable(),
});

/** Settings the app may write, with per-key validation. */
export const WritableSettingValues = {
  [SETTING_KEYS.activeStatuses]: z.array(z.string().min(1).max(40)).min(1).max(20),
  [SETTING_KEYS.categorySlots]: z.record(z.string().max(80), z.enum(SLOTS)),
  [SETTING_KEYS.afterWearByCategory]: z.record(z.string().max(80), z.enum(AFTER_WEAR)),
  [SETTING_KEYS.recentComboDays]: z.number().int().min(0).max(90),
  [SETTING_KEYS.bucketDefinitions]: z.object({ Safe: ShortText, Styled: ShortText, Wildcard: ShortText }),
  /** Written by the Worker itself (POST /api/session/revoke), never by the phone. */
  [SETTING_KEYS.sessionsValidAfter]: IsoUtc,
} as const;
export const WRITABLE_SETTING_KEYS = Object.keys(WritableSettingValues) as (keyof typeof WritableSettingValues)[];

export const SetSettingOp = z.object({
  type: z.literal("set_setting"),
  ...OpBase,
  key: z.enum(WRITABLE_SETTING_KEYS as [string, ...string[]]),
  value: z.unknown(),
  expectedUpdatedAt: z.string().max(40).nullable(),
});

export const UndoOp = z.object({
  type: z.literal("undo"),
  ...OpBase,
  reversesOperationId: OperationId,
});

export const OperationRequest = z.discriminatedUnion("type", [
  SetAvailabilityOp,
  WearOp,
  WashOp,
  CombinationOp,
  EditItemOp,
  UpdateExtrasOp,
  SetSettingOp,
  UndoOp,
]);
export type OperationRequest = z.infer<typeof OperationRequest>;
export type SetAvailabilityOp = z.infer<typeof SetAvailabilityOp>;
export type WearOp = z.infer<typeof WearOp>;
export type WashOp = z.infer<typeof WashOp>;
export type CombinationOp = z.infer<typeof CombinationOp>;
export type EditItemOp = z.infer<typeof EditItemOp>;
export type UpdateExtrasOp = z.infer<typeof UpdateExtrasOp>;
export type SetSettingOp = z.infer<typeof SetSettingOp>;
export type UndoOp = z.infer<typeof UndoOp>;

/* --------------------------------------------- batch JSON import (fallback) */

export const Substitution = z.object({
  replace: ItemId,
  with: z.array(ItemId).min(1).max(10),
  note: z.string().max(300).optional(),
});

export const BatchImport = z
  .object({
    batch: z.object({
      batch_id: z.string().min(1).max(120),
      schema_version: z.literal(SCHEMA_VERSION),
      intended_local_date: LocalDate,
      timezone: Timezone,
      generated_at_utc: IsoUtc,
      context_summary: ShortText,
      source: z.string().max(60).optional(),
    }),
    candidates: z
      .array(
        z.object({
          outfit_id: z.string().min(1).max(120),
          style_bucket: z.enum(STYLE_BUCKETS),
          rank: z.number().int().min(1).max(99),
          item_ids: z.array(ItemId).min(1).max(LIMITS.outfitItemsMax),
          rationale: z.string().min(1).max(LIMITS.textMax),
          substitutions: z.array(Substitution).max(20).optional(),
          gaps: ShortText.optional(),
        }),
      )
      .min(3)
      .max(200),
    insights: z
      .array(
        z.object({
          insight_id: z.string().min(1).max(120),
          kind: z.enum(INSIGHT_KINDS),
          text: z.string().min(1).max(LIMITS.textMax),
          evidence: ShortText,
          confidence: z.enum(CONFIDENCE),
        }),
      )
      .max(50),
  })
  .describe("Wardrobe HQ outfit batch, JSON import format (schema_version 1)");
export type BatchImport = z.infer<typeof BatchImport>;

/* ------------------------------------- sheet row shapes (documentation/validation) */

const Cell = z.string();
const OptCell = z.string().optional();

export const ActivitySheetRow = z
  .object({
    event_id: Cell.min(1),
    operation_id: Cell.min(1),
    schema_version: z.literal(SCHEMA_VERSION),
    recorded_at_utc: IsoUtc,
    occurred_at_utc: IsoUtc,
    local_date: LocalDate,
    timezone: Timezone,
    actor: z.enum(ACTORS),
    event_type: z.enum(EVENT_TYPES),
    item_id: OptCell,
    quantity: OptCell.describe("positive integer, grouped items only"),
    availability_after: z.union([z.enum(AVAILABILITY), z.literal("")]).optional(),
    expected_event_id: OptCell,
    outfit_items: OptCell.describe("sorted, comma-separated item IDs"),
    outfit_ref: OptCell,
    batch_id: OptCell,
    reason: OptCell,
    reverses_operation_id: OptCell,
    payload: OptCell.describe("JSON text, max 2000 characters"),
  })
  .describe("Activity tab row (append-only)");

export const ItemExtrasSheetRow = z
  .object({
    item_id: ItemId,
    stock_mode: z.union([z.enum(STOCK_MODES), z.literal("")]).optional(),
    quantity: OptCell.describe("positive integer; blank means unknown"),
    after_wear: z.union([z.enum(AFTER_WEAR), z.literal("")]).optional(),
    slot: z.union([z.enum(SLOTS), z.literal("")]).optional(),
    art_type: OptCell,
    art_color: OptCell,
    photo_ref: OptCell,
    notes: OptCell,
    updated_at_utc: OptCell,
    updated_by: OptCell,
  })
  .describe("Item Extras tab row");

export const SettingsSheetRow = z
  .object({
    key: Cell.min(1),
    value_json: Cell.describe("JSON text"),
    updated_at_utc: OptCell,
    updated_by: OptCell,
    reason: OptCell,
    schema_version: OptCell,
  })
  .describe("Settings tab row");

export const BatchSheetRow = z
  .object({
    batch_id: Cell.min(1),
    status: z.enum(BATCH_STATUSES),
    schema_version: Cell,
    intended_local_date: LocalDate,
    timezone: Timezone,
    generated_at_utc: IsoUtc,
    expected_outfit_count: Cell.describe("non-negative integer"),
    expected_insight_count: Cell.describe("non-negative integer"),
    context_summary: OptCell,
    source: OptCell,
    failure_details: OptCell,
  })
  .describe("Batches tab row. The newest row for a batch_id wins.");

export const CandidateSheetRow = z
  .object({
    outfit_id: Cell.min(1),
    batch_id: Cell.min(1),
    style_bucket: z.enum(STYLE_BUCKETS),
    rank: Cell.describe("positive integer"),
    item_ids: Cell.min(1).describe("comma-separated permanent item IDs"),
    rationale: Cell.min(1),
    substitutions_json: OptCell.describe('JSON: [{"replace":"ID","with":["ID"],"note":"…"}]'),
    gaps: OptCell,
  })
  .describe("Candidates tab row");

export const InsightSheetRow = z
  .object({
    insight_id: Cell.min(1),
    batch_id: Cell.min(1),
    kind: z.enum(INSIGHT_KINDS),
    text: Cell.min(1),
    evidence: OptCell,
    confidence: z.enum(CONFIDENCE),
    generated_at_utc: OptCell,
  })
  .describe("Insights tab row");
