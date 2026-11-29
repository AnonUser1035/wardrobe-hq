# ChatGPT side: setup and handoff

The app never calls an AI model. Outfits and insights come from a ChatGPT scheduled
task that reads and writes the same Google Sheet through ChatGPT's connected Google
Sheets tools. Nothing here is automatic or installed by this repository: the
deployed Worker is not a ChatGPT plugin, and nothing syncs your project files.

## Status

| Piece | State |
|---|---|
| Sheet contract (tabs, columns, validation) | Built and tested in this repo |
| App reads ready batches from the sheet | Built and tested with test fixtures |
| ChatGPT writing batches via the Sheets connector | **Not set up or tested yet** |
| Scheduled (unattended) run | **Not set up or tested yet** |
| Manual fallback: paste batch JSON in Settings → Import | Built and tested |

## One-time setup

1. **Connect Google Sheets in ChatGPT**, using the Google account that owns the
   sheet, and confirm in an interactive chat that ChatGPT can both read the sheet
   and append a test row. If it can only read, use the JSON fallback below.
2. **Put rules where the task can read them.** A scheduled task may not see your
   project's conversations or uploaded files. Anything it must follow should be in
   the sheet: `Style Profile` (already there) and, optionally,
   `style.bucket_definitions` in `Settings` with the exact Safe/Styled/Wildcard
   wording.
3. **Create the scheduled task** with the prompt in
   [daily-task-prompt.md](daily-task-prompt.md) (a filled-in copy with your sheet
   URL is in `private/daily-task-prompt.md`). Schedule it early enough to finish
   before you get dressed.
4. **Watch the first runs.** Check in the app's Settings → Recent batches:
   - `ready`: shown on Today.
   - `ready` but rejected: the reason is listed. Common causes are a count
     mismatch, an unknown ID, or a duplicate rank.
   - `failed` or `draft`: ignored.

## How a batch is published

Draft first, rows second, read back, ready last. The full rules are in
[data-contract.md](data-contract.md) §6, and the JSON Schemas are in
[schemas/](schemas/). The app validates every `ready` batch itself before
showing it, so a malformed batch is ignored rather than displayed, and the last
good batch keeps showing with its own date.

## Manual fallback: JSON import

If the connector can't write, ask ChatGPT for the batch as JSON in this shape
(see [schemas/batch-import.schema.json](schemas/batch-import.schema.json)):

```json
{
  "batch": {
    "batch_id": "B-20261201-0700",
    "schema_version": "1",
    "intended_local_date": "2026-12-01",
    "timezone": "America/New_York",
    "generated_at_utc": "2026-12-01T11:55:00Z",
    "context_summary": "Weather: not available. Calendar: not available.",
    "source": "chatgpt-manual"
  },
  "candidates": [
    { "outfit_id": "B-20261201-0700-S1", "style_bucket": "Safe", "rank": 1,
      "item_ids": ["XX-001", "XX-002", "XX-003"], "rationale": "…",
      "substitutions": [{ "replace": "XX-002", "with": ["XX-004"], "note": "…" }],
      "gaps": "" }
  ],
  "insights": [
    { "insight_id": "B-20261201-0700-I1", "kind": "tentative_pattern", "text": "…",
      "evidence": "Activity rows …", "confidence": "low" }
  ]
}
```

Paste it into the app under **Settings → Import and export → Import a batch**. Tap
**Validate** first: nothing is written until the batch is valid. **Import** then
publishes it the same draft → rows → ready way.

This is a stopgap. It is not the same as a working daily automation.

## What ChatGPT should and shouldn't touch

| Tab | ChatGPT |
|---|---|
| Inventory, Style Profile, Outfit Log, Preference Events | Yours to maintain, as today. New garments and IDs are added here. |
| Batches, Candidates, Insights | Writes new rows (never edits earlier batches). |
| Settings | May add `chatgpt.*` keys and `style.bucket_definitions`. |
| Activity, Current, Item Extras | Read only. |

The daily task can copy app wears (Activity `worn` rows) into Outfit Log and
Preference Events if you want your formula scores to reflect them.
