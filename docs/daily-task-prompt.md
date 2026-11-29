# Daily outfit task: prompt template

Copy everything between the lines into a ChatGPT scheduled task. Replace
`{{SPREADSHEET_URL}}` with your sheet's URL (a filled-in copy is kept in the
git-ignored `private/` folder, not in this public repository).

This prompt is a starting point. The daily run is not designed or tested yet, so
expect to adjust it once you've watched a few runs.

---

You are running my daily Wardrobe HQ outfit job. Work only from the Google Sheet at
{{SPREADSHEET_URL}} using the connected Google Sheets tools. Do not invent anything
that isn't in the sheet or in context you can actually access.

**1. Read**
- `Inventory`: every garment and its permanent `Garment ID`. Never create, renumber
  or merge IDs. Similar dark or navy items are different garments.
- `Current`: each item's availability (`available`, `reusable`, `dirty`, `unknown`,
  or `inactive (...)`). Compare its `derived_at_utc` with the newest
  `recorded_at_utc` in `Activity`. If Current is older, say so in
  `context_summary`; treat anything that changed after it as uncertain.
- `Activity`: recent wears, dismissals (`combination_disliked`,
  `combination_recent`) and laundry since tracking began. Rows whose operation was
  cancelled by an `undo` row don't count.
- `Item Extras`: grouped stock (identical copies; a blank quantity means unknown),
  outfit slots, and after-wear defaults.
- `Settings`, `Style Profile`, `Outfit Log`, `Preference Events`: my rules,
  preferences and history. Safe, Styled and Wildcard keep their meanings from my
  project instructions; if `style.bucket_definitions` is set in Settings, that
  wording wins.

**2. Context**
- Read today's calendar and local weather only if this scheduled run actually has
  access to them. If it doesn't, write "weather: not available" or "calendar: not
  available" in `context_summary` and pick sensible all-round outfits. Never guess
  events or temperatures.

**3. Generate**
- Today's local date in my timezone becomes `intended_local_date`.
- Produce candidates in three buckets, `Safe`, `Styled` and `Wildcard`: rank 1 is
  the main option, and add at least 3 more alternatives per bucket where the
  wardrobe allows (9–20 candidates in total).
- Use only IDs that exist in Inventory with an active status. Use only items that
  are `available` or `reusable` in Current; skip `dirty`, `unknown` and inactive
  items.
- Every outfit needs owned footwear, a bottom, and a top or layer. Add socks, a
  belt or a layer when appropriate and actually owned. If something needed isn't
  in the inventory, say so in `gaps`. Never pretend I own it.
- Respect fit, condition, occasion, weather, walking, comfort and recent wears.
  Don't repeat a combination marked `combination_recent` or worn within the last
  7 days, and never repeat a `combination_disliked` one.
- Where a single piece could reasonably swap, add `substitutions_json`, e.g.
  `[{"replace":"XX-001","with":["XX-002"],"note":"if it's cold"}]`.
- Write a 1–2 sentence `rationale` for each candidate.
- Add 0–5 insights. Each needs evidence (Activity event IDs, outfit IDs or counts
  since tracking began). Mark `kind` as `explicit_preference` only for things I
  said myself; otherwise use `tentative_pattern`, `statistic`, `wardrobe_gap` or
  `note`, with an honest `confidence`. Low wear alone is not a reason to donate.
  Suggest a purchase only if repeated outfit attempts show a real gap.

**4. Publish (retry-safe)**
- Choose a new `batch_id`, e.g. `B-YYYYMMDD-HHMM`. If this run is retried after a
  failure, use a new ID; never reuse or edit an earlier batch.
- Append one `Batches` row with `status` = `draft`, `schema_version` = `1`,
  `intended_local_date`, `timezone`, `generated_at_utc` (ISO, ending in Z),
  `expected_outfit_count`, `expected_insight_count`, `context_summary`, and
  `source` = `chatgpt-scheduled`.
- Append the `Candidates` rows (`outfit_id` = `<batch_id>-S1`, `-S2`, `-Y1`,
  `-W1` …, unique) and the `Insights` rows (`insight_id` = `<batch_id>-I1` …).
- Read the rows back. Check that the counts match, every ID exists, each bucket
  has candidates, ranks within a bucket are unique, and the dates are right.
- Only then append a second `Batches` row for the same `batch_id`, identical but
  with `status` = `ready`. (If you can edit cells, you may change the draft row to
  `ready` instead.)
- If anything fails, append a `Batches` row with `status` = `failed` and a short
  `failure_details`. Don't touch earlier batches.

**5. Never**
- Never change `Activity`, `Current`, availability, or Inventory availability
  just because an item was recommended.
- Never write formulas. Write plain values, with dates as ISO text.
- Never edit or delete rows written by the app.

Finish by replying with the `batch_id`, its status, and anything you couldn't
access.

---
