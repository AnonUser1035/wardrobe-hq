# Operations, limits and recovery

## Day to day

- **Refresh** (↻) re-reads the sheet. It never generates outfits. The app also
  refreshes when it comes back to the foreground after two minutes or more.
- **Every change is one operation** with an ID generated on the phone. Retrying a
  failed save reuses that ID, so it can't be recorded twice.
- **If a save fails**, the screen goes back to how it was and a "Not saved"
  message offers Retry. When the message says part of the change was recorded,
  retrying finishes it safely.
- **Undo** writes a new `undo` row. Nothing is deleted from Activity, and undone
  rows show crossed out in an item's history.

## Concurrency and consistency limits

Google Sheets is not a transactional database. Specifically:

- **No unique constraints.** Two retries arriving at exactly the same time could
  both append. Event IDs are deterministic and only the first copy counts, so
  state and wear counts stay correct. The duplicate rows remain and are listed
  under Settings → Sheet diagnostics.
- **No compare-and-swap.** Laundry, item edits, settings and undo compare what
  the phone saw with the sheet just before writing, and refuse with a review
  prompt on a mismatch. A window of about a second remains between that check and
  the write. That's acceptable for one person and is documented, not prevented.
- **Multi-cell writes aren't atomic.** Activity rows are written first, in one
  request, and sheet edits (Inventory, Item Extras, Settings) second. If the
  second write fails, the response says so and a retry completes it.
- **Current is derived.** It's rewritten after each change. If that rewrite
  fails, the change still stands; Current catches up on the next change or via a
  rebuild (`POST /api/admin/rebuild-current`).
- **Rows written by other writers.** Activity rows from ChatGPT or manual edits
  that don't match the contract are skipped and listed in diagnostics, never
  silently applied.
- **Sheets API quotas.** A refresh is two API calls; a change is about five. The
  free quota (per-minute read and write limits) is far above one person's use. If
  Google rate-limits a request, the app says so and nothing is half-applied.
- **Worker CPU.** The Workers free plan allows 10 ms of CPU per request. Parsing
  roughly 10k Activity rows stays well under that; archive old rows if Activity
  ever approaches ~50k.

## Backup: export

Settings → **Download full export** saves a JSON file containing every tab of the
spreadsheet, formulas included. Take one before large manual edits and keep it
somewhere private: it contains your whole wardrobe.

## Recovery

| Problem | Fix |
|---|---|
| A tab was deleted or damaged | Restore it from Google Sheets' version history (File → Version history), or recreate it from an export (below). |
| App tabs are missing | Settings → Sheet setup → Run setup. It creates only the missing tabs with header rows. |
| A bad batch keeps showing as rejected | Append a `Batches` row for that `batch_id` with `status` = `withdrawn`, or just let the next valid batch replace it. |
| An Activity row is wrong | Don't delete it. Undo it in the app, or add a corrective `availability_set` from the Closet. |
| Current looks wrong | It's derived. Make any change in the app, or call rebuild-current. |
| Sign-in suddenly fails for everyone | Check `GOOGLE_CLIENT_ID` (Worker var) and `WARDROBE_GOOGLE_CLIENT_ID` (repo variable) match the OAuth client, and that the Pages origin is an authorised JavaScript origin. |
| "The Worker cannot open the spreadsheet" | Re-share the sheet with the service account email (Editor), or check `SPREADSHEET_ID`. |

### Recreating a tab from an export

```sh
node scripts/export-to-csv.mjs wardrobe-export-YYYY-MM-DD.json private/restore/
```

This writes one CSV per tab into the (git-ignored) folder. In Google Sheets,
create an empty tab with the same name, then use File → Import → Upload → "Replace
current sheet". Formulas come back as text starting with `=`; for formula columns,
re-enter the formula in the first data row and fill it down.

## Rotating credentials

- **Service account key:** create a new key in Google Cloud, run
  `npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_JSON` (from `worker/`) and paste
  the new key, then delete the old key in Google Cloud. Don't save key files in
  this folder.
- **Owner:** to change the allowed Google account, update `OWNER_GOOGLE_SUB`. A
  signed-in account that isn't the owner sees its own ID on the error screen.
