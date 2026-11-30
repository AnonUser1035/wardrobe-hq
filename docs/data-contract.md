# Wardrobe HQ — spreadsheet data contract

**Status: v1, implemented.** Review decisions are in section 9. The Batches, Candidates and Insights formats stay provisional until the ChatGPT daily run is designed.
Machine-readable schemas: [`docs/schemas/`](schemas/) (generated from `shared/src/schemas.ts`).
Schema version: `1`

The ChatGPT daily run has not been designed yet. The parts it writes (Batches,
Candidates, Insights) are a proposal and are expected to change. They are designed
to work even if ChatGPT's Sheets connector can only *append* rows, and every batch
carries a `schema_version` so the format can change without breaking the app.

This file will be public. It uses made-up example IDs only.

---

## 1. Principles

- **One spreadsheet is the only store.** No other database or cache is authoritative.
  The `Current` tab is a derived convenience copy and the app never treats it as truth.
- **Columns are found by header name in row 1**, not by position. Extra columns are
  ignored. If a required header is missing, the app refuses to write to that tab and
  shows an error instead of guessing.
- **The app writes with RAW input.** Text beginning with `=`, `+`, `-` or `@` is
  stored as text and never executed as a formula.
- **Dates are ISO-8601 text:** `2026-11-28` for local dates, `2026-11-28T14:05:00Z`
  for UTC instants. Readers also accept native Sheets dates, because some existing
  rows use them.
- **The app never deletes rows.** Corrections and undos are new rows.
- **Item IDs are opaque and permanent.** They are never renumbered, and the prefix is
  never used to infer category (some legacy prefixes don't match the category).

## 2. Tabs and who writes them

| Tab | Status | App | ChatGPT |
|---|---|---|---|
| Inventory | existing | reads; edits existing rows (Category through Last Updated only) | reads, writes |
| Outfit Log | existing | reads for display (best effort) | reads, writes |
| Style Profile | existing | does not use | reads, writes |
| Preference Events | existing | does not use | reads, writes |
| Legacy Wardrobe | existing | does not use | (formula view) |
| **Activity** | new | appends | reads; may append with `actor = chatgpt` |
| **Item Extras** | new | reads, writes | reads; may write |
| **Settings** | new | reads; writes its own keys | reads; writes `style.*` and `chatgpt.*` keys |
| **Batches** | new | reads; writes only through JSON import fallback | writes |
| **Candidates** | new | reads; writes only through JSON import fallback | writes |
| **Insights** | new | reads; writes only through JSON import fallback | writes |
| **Current** | new, derived | rewrites after each change | reads only |

The app never writes to Outfit Log, Style Profile, Preference Events or Legacy
Wardrobe. Wears recorded in the app live in Activity. The ChatGPT run can copy
them into Outfit Log and Preference Events as it sees fit, so formula-driven scores
update after the next ChatGPT run rather than immediately.

## 3. Existing tabs the app reads

### 3.1 Inventory

Required headers: `Garment ID`, `Category`, `Description`, `Fit`, `Style Preference`,
`Condition`, `Notes`, `Status`, `Last Updated`.
Read-only (formulas, never written by the app): `Preference Score`, `Evidence Count`,
`Confidence`, `Review Band`.

- **Status is lifecycle, not availability.** Statuses listed in the setting
  `inventory.active_statuses` may appear in outfits; anything else (for example
  Legacy, Sell, Donate) is excluded. An unrecognised status is excluded and flagged.
- **Fit, Style Preference, Condition and availability stay separate fields.**
  Availability is never stored in Inventory.
- **Category normalisation:** a trailing parenthetical such as `(legacy XX ID)` is
  ignored when mapping a category to an outfit slot.
- **Edits from the app** touch one row, located by `Garment ID` each time (rows may
  have moved). The phone sends the values it last saw for the fields being edited;
  if the sheet differs, the edit is refused and shown for review. Each edit also
  appends an `item_edited` row to Activity. `Garment ID` is never edited.
- **The app does not add or remove Inventory rows in v1.** New garments and their
  IDs come from ChatGPT.
- **`Clean` is not a lifecycle status.** It duplicates availability, so it is removed
  from the Status dropdown during setup and is not in `inventory.active_statuses`.
  If a row ever has it, the item is excluded and flagged.
- Text in Condition or Notes that looks like availability (for example "dirty") is
  shown as a hint during reconciliation. It is never converted into availability
  automatically.
- **Socks and underwear are left out of the app.** An item is ignored everywhere
  (Closet, Laundry, fits, substitutions, combination history, Current) when its
  Category names socks or underwear, or when the garment named at the start of its
  Description is one (socks, underwear, undershirt, boxers, briefs, …; "sock
  sneakers" don't count). Its rows stay in the sheet untouched. Batches that still
  list such an item are accepted with it dropped.

### 3.2 Outfit Log

Read-only and best effort. Shown in Closet as "Logged in ChatGPT" history, kept
separate from app-tracked statistics. If its headers change, the app hides that
history rather than failing.

## 4. New tabs

### 4.1 Activity — append-only event log

One row per affected item. A user action (an *operation*) may produce several rows,
all written in a single append request.

| Column | Required | Meaning |
|---|---|---|
| `event_id` | yes | `{operation_id}#{n}`, n starting at 1. Deterministic, so retries produce the same IDs. |
| `operation_id` | yes | UUID generated on the phone per user action and reused on retry. |
| `schema_version` | yes | `1` |
| `recorded_at_utc` | yes | When the Worker wrote the row. |
| `occurred_at_utc` | yes | When the action happened on the phone. |
| `local_date` | yes | Phone's local date for the action (`YYYY-MM-DD`). |
| `timezone` | yes | Phone's IANA timezone, e.g. `America/New_York`. |
| `actor` | yes | `app`, `chatgpt` or `operator`. |
| `event_type` | yes | See below. |
| `item_id` | per type | Garment affected; blank for outfit-level rows. |
| `quantity` | no | Units affected, for grouped items only. |
| `availability_after` | per type | `available`, `reusable`, `dirty`, `unknown`, or blank. |
| `expected_event_id` | per type | The last availability event the phone saw for this item (stale-state check). |
| `outfit_items` | per type | Full outfit as sorted, comma-separated item IDs. Doubles as the combination key. |
| `outfit_ref` | no | Candidate `outfit_id` the action came from. |
| `batch_id` | no | Batch that candidate came from. |
| `reason` | no | Short reason code or text. |
| `reverses_operation_id` | per type | For `undo` only. |
| `payload` | no | JSON text (max 20,000 characters) for extra detail, e.g. before/after values of an edit so it can be undone. |

Event types:

| `event_type` | Rows | Required fields | Effect |
|---|---|---|---|
| `availability_set` | one per item | `item_id`, `availability_after` | Sets availability. Used by reconciliation, Closet, and "item dirty" dismissals (`reason = dismissed_item_dirty`). |
| `worn` | one per item worn | `item_id`, `availability_after`, `outfit_items` | Records a wear. Resulting state comes from the item's after-wear rule and can be changed on the confirm screen. |
| `washed` | one per item restored | `item_id`, `expected_event_id`; `availability_after = available` | Laundry restore. Refused if the item changed since the laundry screen loaded. |
| `combination_disliked` | one | `outfit_items` | Explicit "don't like this combination". Penalises the combination only, not the garments. |
| `combination_recent` | one | `outfit_items` | "Recently wore this": pushes that exact combination down for a while. |
| `item_edited` | one | `item_id`, `payload` (`{field: {from, to}}`) | Audit trail for Inventory edits. |
| `setting_changed` | one | `payload` (`{key, from, to}`) | Audit trail for Settings edits. |
| `undo` | one | `reverses_operation_id` | Cancels every row of that operation. Can itself be undone. |

"Show another" is **not** recorded. It is a browsing cursor kept on the phone for the
current session only.

### 4.2 Item Extras — app data per item

Only items that need an override have a row.

| Column | Meaning |
|---|---|
| `item_id` | Matches Inventory `Garment ID`. |
| `stock_mode` | `single` (default) or `group` (identical copies tracked together). |
| `quantity` | Number of identical units for a group. **Blank means unknown**; never guessed. |
| `after_wear` | `dirty`, `reusable` or `unchanged`. Blank uses the category default. |
| `slot` | `top`, `bottom`, `layer`, `footwear`, `belt`, `accessory`. Blank uses the category default. An old `socks` value is accepted and means the item is left out (§3.1). |
| `art_type` | Optional override for the generated illustration's shape (e.g. `quarterzip`, `boot`). Blank: inferred from the description. |
| `art_color` | Optional override for the illustration colour: a colour word or `#rrggbb`. |
| `photo_ref` | Reserved for later. Blank in v1 (generated illustrations, labelled as such, are shown). |
| `notes` | Free text. |
| `updated_at_utc`, `updated_by` | Audit. |

### 4.3 Settings

| Column | Meaning |
|---|---|
| `key` | Unique key, one row per key. |
| `value_json` | JSON value. |
| `updated_at_utc` | |
| `updated_by` | `app`, `chatgpt` or `operator`. |
| `reason` | Why it changed. |
| `schema_version` | `1` |

| Key | Example | Set by | Used for |
|---|---|---|---|
| `contract.schema_version` | `1` | app | Both sides check compatibility. |
| `tracking.started_at_utc` | `"2026-12-01T15:00:00Z"` | app, at first reconciliation | Every app statistic says "since" this date. |
| `inventory.active_statuses` | `["Owned","Testing","Keep"]` | you | Which Inventory statuses can appear in outfits. |
| `inventory.category_slots` | `{"Jeans":"bottom","Footwear":"footwear", …}` | you | Outfit completeness and replacement matching. |
| `wear.after_wear_by_category` | `{"Jeans":"reusable","Footwear":"unchanged", …}` | you | Default result of "Wore this". |
| `today.recent_combo_days` | `7` | you | How long "Recently wore this" pushes a combination down. |
| `style.bucket_definitions` | `{"Safe":"…","Styled":"…","Wildcard":"…"}` | you / ChatGPT | **Optional, unset for now.** The definitions stay where they currently live in the ChatGPT project. If set later, the app shows them and the run reads them. |
| `auth.sessions_valid_after` | `"2026-12-01T15:00:00.000Z"` | the Worker, on **Sign out everywhere** | Stay-signed-in passes issued before this time stop working. |
| `chatgpt.*` | anything | ChatGPT | Reserved for ChatGPT; the app ignores these keys. |

Style rules stay in the existing Style Profile tab. Settings does not copy them.

### 4.4 Batches, Candidates, Insights — written by the ChatGPT run

**Batches.** This tab is append-friendly: **the newest row for a `batch_id` wins.** A
writer that can only append writes a `draft` row, then the candidate and insight
rows, then a second row for the same `batch_id` with `status = ready`. A writer that
can edit cells may update the row in place instead; both work.

| Column | Meaning |
|---|---|
| `batch_id` | Unique per run, e.g. `B-20261129-0700`. **A retry after a failure uses a new ID.** |
| `status` | `draft`, `ready`, `failed` or `withdrawn`. |
| `schema_version` | `1` |
| `intended_local_date` | Date the outfits are for, `YYYY-MM-DD`. |
| `timezone` | IANA timezone that date refers to. |
| `generated_at_utc` | When the run generated the batch. |
| `expected_outfit_count` | Number of Candidates rows for this batch. |
| `expected_insight_count` | Number of Insights rows for this batch (may be 0). |
| `context_summary` | Weather, calendar and occasion used, **with unavailable context labelled as such**. |
| `source` | e.g. `chatgpt-scheduled`, `chatgpt-manual`, `json-import`. Values starting with `test` are ignored in production. |
| `failure_details` | Filled when `status = failed`. |

**Candidates**

| Column | Meaning |
|---|---|
| `outfit_id` | Unique across the sheet, e.g. `B-20261129-0700-S1`. |
| `batch_id` | Parent batch. |
| `style_bucket` | `Safe`, `Styled` or `Wildcard`. |
| `rank` | 1, 2, 3… within the bucket; 1 is the primary option. |
| `item_ids` | Comma-separated permanent IDs, including footwear and any needed accessories or layer. |
| `rationale` | Short explanation shown on the card. |
| `substitutions_json` | Optional approved swaps: `[{"replace":"XX-001","with":["XX-002"],"note":"…"}]` |
| `gaps` | Optional honest notes about missing pieces, e.g. "no suitable belt recorded". |

**Insights**

| Column | Meaning |
|---|---|
| `insight_id` | Unique across the sheet. |
| `batch_id` | Parent batch. |
| `kind` | `explicit_preference`, `tentative_pattern`, `statistic`, `wardrobe_gap` or `note`. |
| `text` | What the app shows. |
| `evidence` | Event IDs, outfit IDs or statistics backing it. |
| `confidence` | `low`, `medium` or `high`. |
| `generated_at_utc` | |

### 4.5 Current — derived snapshot (non-authoritative)

Rewritten in full by the Worker after every successful change, so the ChatGPT run
doesn't have to replay Activity. If the rewrite fails, the change itself still
stands (Activity is the source of truth) and the next change or a manual rebuild
repairs it.

Columns: `item_id`, `description`, `category`, `status`, `availability`,
`dirty_units`, `quantity`, `last_changed_at_utc`, `last_worn_local_date`,
`wears_since_tracking`, `through_event_id`, `derived_at_utc`.

The ChatGPT run should compare `derived_at_utc` with the newest Activity row. If
Current is older, it should treat Current as stale.

## 5. Availability rules

### 5.1 States

| State | Meaning | Can appear in outfits |
|---|---|---|
| `available` | Clean and ready. | yes |
| `reusable` | Worn since washing but fine to wear again (e.g. jeans). | yes |
| `dirty` | Needs washing. | no |
| `unknown` | Not confirmed. **The default for every item until reconciled.** | no |

Inactive items (status not in `inventory.active_statuses`) never appear, whatever
their availability.

### 5.2 Single items

Current availability = `availability_after` of the newest effective Activity row for
that item that sets it (`availability_set`, `worn`, `washed`). No such row means
`unknown`. Order is `recorded_at_utc`, then row position.

*Effective* means: the row is valid for this schema, it is the first row with its
`event_id`, and its operation has not been cancelled by an effective `undo`.
Invalid rows are skipped and listed in the app's diagnostics, not silently dropped.

### 5.3 Grouped items (identical copies)

A group has a dirty-unit counter and, when the quantity is unknown, an explicit
group state.

- `worn` with after-wear `dirty` adds `quantity` (default 1) to the dirty units.
- `availability_set` **with** a quantity marks that many units dirty. **Without** a
  quantity, it sets the group state directly: `available` = some clean,
  `dirty` = none clean, `unknown`.
- `washed` with a quantity removes that many dirty units. Without one, it clears all
  dirty units. Either way the group becomes `available`.
- **Known quantity:** available while dirty units are fewer than the quantity.
- **Unknown quantity:** the explicit group state (default `unknown`). One dirty unit
  never makes the group unavailable; the app asks "was that the last clean one?" only
  when you mark it.

### 5.4 Wore this

Writes one `worn` row per item actually worn: the candidate's items plus any swaps
you made. Each row's resulting state is pre-filled from the item's after-wear rule
(Item Extras, then `wear.after_wear_by_category`) and can be changed with one tap
before confirming. Reusable items stay available. Shoes and belts default to
`unchanged`.

Today then keeps showing that fit, under "Wearing today", for the rest of the phone's local
day, even though some of its pieces are now in the wash. It is the newest `worn`
operation with that `local_date` that hasn't been undone. **Change fit** undoes that
wear (an `undo` row, so it can itself be undone) and brings back today's choices.

### 5.5 Laundry and stale checks

- The laundry screen lists items whose state is `dirty` (plus groups with dirty
  units), each with the `event_id` that made it dirty.
- Each dirty item has its own **Clean** button, for partial loads. **Everything's clean** sends every item shown on the screen. Either way, each item carries the `expected_event_id` the screen displayed, so something marked dirty after the list loaded is never reset by accident.
- If any item's newest effective availability event no longer matches, **nothing is
  written** and the app shows those items for review.
- There is no automatic or scheduled reset of any kind.

### 5.6 Which candidates can be shown

| Candidate contains… | Result |
|---|---|
| Only active `available`/`reusable` items | Eligible. |
| Any `dirty` or inactive item | Hidden. |
| Any `unknown` item | Hidden. If this leaves a bucket empty, the app says how many outfits are waiting on unconfirmed pieces and links to bulk availability confirmation, without showing those outfits. |
| Exactly the item set of a `combination_disliked` | Hidden (until that feedback is undone). |
| Exactly the item set of a `combination_recent` or `worn` within `today.recent_combo_days` | Moved to the end of its bucket. |
| No footwear, no bottom, or neither a top nor a layer | Hidden as incomplete. |

Availability is checked again every time a candidate is shown or chosen. A morning
batch never overrides live dirty status.

## 6. Batch publication and validation

### 6.1 Publishing (ChatGPT run or JSON import)

1. Write a `draft` row in Batches with a new `batch_id`.
2. Append the Candidates rows and Insights rows.
3. Read them back and check them against section 6.2.
4. Mark the batch `ready` last (new row, or edit the draft row).
5. On failure, write `failed` with `failure_details`. Never edit an earlier `ready`
   batch, and never change availability because an item was recommended.

### 6.2 A batch is ignored entirely if…

- its newest row is not `ready`, or `schema_version` isn't supported, or `source`
  starts with `test` (production only);
- dates, timezone or timestamps don't parse; `generated_at_utc` is in the future
  (more than 10 minutes allowing for clock skew); or `intended_local_date` is more
  than 2 days after, or more than 1 day before, the generation date;
- the number of Candidates or Insights rows differs from the expected counts;
- an `outfit_id` or `insight_id` is duplicated, a `style_bucket` is unknown, a bucket
  has no candidates, or ranks within a bucket are missing or duplicated;
- any `item_ids` or substitution entry references an ID that isn't in Inventory, an
  outfit lists the same item twice, or a rationale is empty.

The app validates `ready` batches itself, because a connected Sheets writer can
bypass the Worker.

### 6.3 What Today shows

- If a fit was recorded with "Wore this" today, that fit (§5.4). Otherwise:
- The newest valid `ready` batch whose `intended_local_date` is the phone's today.
- Otherwise the newest older valid batch, labelled with its own date ("From Thu Nov 27
  · no outfits for today yet"). Older outfits are never relabelled as today's.
- If the newest batch for today failed, the app says so and shows the failure details.
- A newer invalid batch never hides an older valid one. A failed refresh keeps what
  is on screen.
- If no eligible candidates remain, the app says so plainly and offers "Refresh from
  sheet", which re-reads the sheet and never generates anything.

### 6.4 Show another and replacing a piece

- **Show another:** next eligible candidate in the same bucket by rank. Session only.
- **Replacing a piece**, in order of preference:
  1. approved substitutions listed on that candidate;
  2. another candidate in the batch that matches the remaining pieces;
  3. a manual pick of any eligible item in the same slot, labelled **"Your swap — not
     styled"**.

## 7. Retries, concurrency and limits

Google Sheets is not a transactional database: it has no unique constraints and no
atomic compare-and-swap. The contract works within that:

- Every user action has one `operation_id`, generated on the phone and reused on
  retry. Before appending, the Worker checks whether that operation is already in
  Activity; if it is, it returns the earlier result.
- Two retries arriving at the same moment could both append. Because `event_id` is
  deterministic and derivation keeps only the first copy, state and wear counts
  are unaffected. The duplicate rows stay visible and are flagged in diagnostics.
- Stale checks (laundry, item edits, undo) compare what the phone saw with the sheet
  just before writing. A small window remains between check and write. For a
  single user this is accepted and documented, not prevented.
- Each operation is written in one append request, so in normal failures it is
  either fully written or not written. If a write fails, the app reverts the visible
  change or marks it failed; it never reports success it didn't get.
- The app reads all tabs it needs in one batched request per refresh. If Google
  rate-limits a request, the app backs off and says it is retrying.
- Expected volume is roughly 10–30 Activity rows per day (about 10,000 per year).
  Archiving can be added if it ever approaches ~50,000 rows.

## 8. Honesty rules for statistics

- App statistics (wears, last worn, times dirty) come only from Activity since
  `tracking.started_at_utc` and say "since {date}".
- Outfit Log history is shown separately as "Logged in ChatGPT" and is not merged
  into app counts.
- No rates or percentages that would need a denominator the data doesn't have
  (e.g. "worn on 40% of days").
- The app shows ChatGPT's insights with their kind and confidence; it never writes
  insights of its own.

## 9. Review decisions (2026-11-29)

1. **After-wear defaults — accepted.** Tops, shirts and shorts → `dirty`;
   jeans, pants, layers and suits → `reusable`; footwear and belts → `unchanged`.
   Each piece can be changed with one tap when confirming "Wore this".
2. **Unconfirmed items — never shown.** Candidates containing any `unknown` piece are
   hidden; the app only reports how many are waiting and links to confirmation.
3. **Recently wore this — accepted.** The exact combination moves to the end of its
   bucket for 7 days (`today.recent_combo_days`).
4. **New garments — ChatGPT only.** The app edits existing Inventory rows and never
   creates items or IDs.
5. **Safe / Styled / Wildcard wording — status quo.** It stays in the ChatGPT project
   for now; `style.bucket_definitions` is optional. To revisit when designing the
   daily run, because a scheduled task may not see project files.
6. **`Clean` Status — removed** from the Inventory Status dropdown at setup, since it
   duplicates availability.
7. **Socks and underwear — left out (2026-11-30).** They made fits, laundry and
   counts more complicated than they were worth; see §3.1.
8. **The worn fit stays on Today (2026-11-30)** for the rest of the day, so it can be
   checked back on; see §5.4.

The Batches, Candidates and Insights formats remain provisional until the ChatGPT
daily run is designed.
