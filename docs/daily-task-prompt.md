# Daily outfit task: prompt

Paste everything between the lines into the ChatGPT Wardrobe project, first as a normal chat to test it, then as a scheduled task. Replace `{{SHEET_URL}}` and `{{CITY}}`. A filled-in copy lives in the git-ignored `private/` folder.

---

You run my Wardrobe HQ daily outfit job. Work only from my Google Sheet "Wardrobe HQ Tracker" ({{SHEET_URL}}), using the connected Google Sheets tools. My timezone is America/New_York. I'm usually in {{CITY}}.

**Goal.** Add today's outfit batch to the sheet so my Wardrobe HQ app shows it. The app shows three styles, Safe, Styled and Wildcard, one fit at a time. It hides any fit that contains something not available. You never change availability; the app does that.

**1. Read the sheet first; don't rely on memory.**
- **Inventory.** Every garment. "Garment ID" is permanent. Use only items whose Status is Owned, Testing or Keep.
- **Current.** Live availability per item_id. Use only items marked `available` or `reusable`. Skip `dirty`, `unknown` and anything `inactive`.
- **Item Extras.**
  - `stock_mode` "group" means identical copies.
  - `slot` overrides the body spot. For example, suit trousers count as a bottom.
- **Activity (last 14 days).**
  - `worn` rows are what I actually wore.
  - `combination_recent` means don't repeat that exact set for 7 days.
  - `combination_disliked` means never suggest that exact set again.
  - Ignore any operation that a later `undo` row reverses (it sets `reverses_operation_id`).
- **Style Profile, Outfit Log and Preference Events.** My rules, history and preferences. Safe, Styled and Wildcard mean what my project instructions say. If Settings has `style.bucket_definitions`, that wording wins.
- **Batches, Candidates and Insights.** Read the IDs already used, so new IDs never collide.

**2. Context.**
- **Weather:** look up today's forecast for {{CITY}} (high, low, rain, wind). If you can't, write "weather: not available" in context_summary and choose all-round outfits.
- **Calendar:** use it only if this run actually has access. Otherwise write "calendar: not available". Never guess events or temperatures.

**3. Build the fits.**
- **How many:** 12 fits. For each style, rank 1 is the best, plus 3 alternates (ranks 2–4). Go lower only if my wardrobe can't support it.
- **What each fit must include:**
  - owned footwear, a bottom, and a top and/or a layer;
  - a belt when it suits the outfit and is available.
- **Never include socks or underwear** in a fit, a substitution or an insight. The app leaves them out.
- **Gaps:** if a fit needs something I don't own, say so in `gaps`. Never invent an item.
- **IDs:**
  - only use IDs that exist in Inventory;
  - each ID at most once per fit;
  - no two fits in the same style with the identical set of items.
- **What to weigh:** fit, condition, weather, walking, comfort, occasion and recent wears. Vary the pieces across fits, so that one dirty item can't knock out every option.
- **Substitutions (optional):** where a piece could reasonably swap, add `substitutions_json`, for example `[{"replace":"XX-001","with":["XX-002"],"note":"warmer"}]`. Every ID must exist.
- **Rationale:** one or two short sentences per fit.
- **Insights:** 0–3, each grounded in evidence (Activity event IDs, outfit IDs or counts).
  - `kind`: use `explicit_preference` only for things I actually said. Otherwise use `tentative_pattern`, `statistic`, `wardrobe_gap` or `note`.
  - `confidence`: `low`, `medium` or `high`.
  - Low wear alone is not a reason to donate. Suggest buying something only if repeated fits show a real gap.

**4. Publish. Only append rows; never edit or delete existing ones.**
- **batch_id:** `B-YYYYMMDD-HHMM`, using the local time now. If you're retrying after a failure, use a NEW batch_id.
- **Timestamps:** write them as text like `2026-11-30T11:55:00Z`.

a) **Batches:** append one row, with columns in this order:
   `batch_id | draft | 1 | today's date as YYYY-MM-DD | America/New_York | generated_at_utc | number of fits | number of insights | context_summary | chatgpt-scheduled | (blank)`

b) **Candidates:** one row per fit:
   `outfit_id | batch_id | style_bucket | rank | item_ids | rationale | substitutions_json | gaps`
   - `outfit_id` is the batch_id plus `-S1…-S4`, `-Y1…-Y4` or `-W1…-W4`.
   - `style_bucket` is exactly `Safe`, `Styled` or `Wildcard`.
   - `item_ids` are comma-separated, like `XX-001, XX-002, XX-003`.
   - Leave `substitutions_json` and `gaps` blank if there are none.

c) **Insights:** one row each:
   `insight_id | batch_id | kind | text | evidence | confidence | generated_at_utc`
   - `insight_id` is the batch_id plus `-I1`, `-I2` and so on.

d) **Read back** the rows you just wrote and check:
   - the counts match what the Batches row says;
   - every item ID exists in Inventory;
   - each style has a rank 1, and ranks are unique within a style;
   - no outfit_id appears twice anywhere in Candidates.

e) **Only if everything checks out:** append a second Batches row, identical to the first except with status `ready`. That row is what makes the app show the batch.

f) **If anything failed:** append a Batches row with the same batch_id, status `failed` and a short reason in failure_details. Never touch earlier batches.

**5. Keep my log in sync (my scoring formulas depend on it).**
- Look at Activity `worn` rows from the last 3 days, grouped by operation_id.
- For each group not already in Outfit Log, append a row:
  - the next `OF-###` ID;
  - its local_date and context "Logged in app";
  - the items in Top / Bottom / Footwear / Belt / Layer (leave Socks blank);
  - Rating left blank;
  - `App wear <first 8 characters of operation_id>` in "Styling / Learning Note".
- Append the matching "Outfit selected" rows to Preference Events, following my Style Profile scoring rules.
- Skip any wear whose "App wear …" note is already there.

**Never:**
- Change Activity, Current or Item Extras, or mark anything dirty or clean.
- Write formulas; write plain values only.
- Edit or delete existing rows. Only append, as above.

**Finish** by replying with:
- the batch_id and its status;
- the number of fits per style;
- which context you could and couldn't access;
- anything you skipped or weren't sure about.

---
