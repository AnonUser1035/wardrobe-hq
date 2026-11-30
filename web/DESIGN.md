---
name: Wardrobe HQ
description: Today's outfit as one dressed figure, with live availability told in two care-label glyphs.
colors:
  label-ink: "#16181d"
  ink-secondary: "#5a5f6b"
  ink-tertiary: "#737883"
  rinse-blue: "#2f5fd0"
  rinse-tape: "#e4ebfa"
  rinse-on-woven: "#a9c0ff"
  ground: "#f3f4f6"
  label-tape: "#ffffff"
  tape-recessed: "#e9ebef"
  rule: "#d9dce2"
  woven-black: "#141518"
  thread: "#eceae4"
  thread-dim: "#9d9b95"
  stage-safe: "#e8ebef"
  stage-styled: "#e5ebe6"
  stage-wildcard: "#ece6ee"
  figure-line: "#c3c8d0"
  art-line: "#2b2e35"
  on-ink: "#ffffff"
  alert: "#b3261e"
  alert-tape: "#fbe9e7"
  alert-strong: "#8f1f18"
typography:
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 650
    letterSpacing: "-0.01em"
  title-small:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 650
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.4
  control:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 600
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 600
  label-id:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 400
    fontFeature: "\"tnum\" 1"
  tab-label:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 600
rounded:
  inner: "9px"
  sm: "10px"
  control: "12px"
  md: "14px"
  sheet: "20px"
  stage: "22px"
  round: "50%"
spacing:
  xxs: "4px"
  xs: "8px"
  sm: "10px"
  md: "12px"
  gutter: "16px"
  lg: "20px"
  xl: "24px"
  tap: "44px"
  bar: "58px"
components:
  button-primary:
    backgroundColor: "{colors.label-ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "{spacing.tap}"
  button-secondary:
    backgroundColor: "{colors.label-tape}"
    textColor: "{colors.label-ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "{spacing.tap}"
  button-secondary-active:
    backgroundColor: "{colors.tape-recessed}"
  button-quiet:
    textColor: "{colors.label-ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "{spacing.tap}"
  button-small:
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "36px"
  icon-button:
    rounded: "{rounded.control}"
    size: "{spacing.tap}"
  care-toggle-rack:
    backgroundColor: "{colors.label-tape}"
    textColor: "{colors.label-ink}"
    rounded: "{rounded.control}"
    size: "{spacing.tap}"
  care-toggle-wash:
    backgroundColor: "{colors.rinse-tape}"
    textColor: "{colors.rinse-blue}"
    rounded: "{rounded.control}"
    size: "{spacing.tap}"
  care-toggle-unconfirmed:
    textColor: "{colors.ink-tertiary}"
    rounded: "{rounded.control}"
    size: "{spacing.tap}"
  rail-care:
    backgroundColor: "{colors.label-tape}"
    textColor: "{colors.label-ink}"
    rounded: "{rounded.round}"
    size: "{spacing.tap}"
  segmented:
    backgroundColor: "{colors.tape-recessed}"
    textColor: "{colors.ink-secondary}"
    rounded: "11px"
    padding: "3px"
  segmented-on:
    backgroundColor: "{colors.label-tape}"
    textColor: "{colors.label-ink}"
    rounded: "{rounded.inner}"
    height: "38px"
  style-tab:
    textColor: "{colors.ink-tertiary}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    height: "{spacing.tap}"
  style-tab-selected:
    textColor: "{colors.label-ink}"
  input:
    backgroundColor: "{colors.label-tape}"
    textColor: "{colors.label-ink}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
    height: "{spacing.tap}"
  search:
    backgroundColor: "{colors.tape-recessed}"
    textColor: "{colors.ink-tertiary}"
    rounded: "{rounded.control}"
    padding: "0 12px"
  tab-bar:
    backgroundColor: "{colors.woven-black}"
    textColor: "{colors.thread-dim}"
    typography: "{typography.tab-label}"
    height: "{spacing.bar}"
  tab-bar-active:
    textColor: "{colors.thread}"
  stage-safe:
    backgroundColor: "{colors.stage-safe}"
    rounded: "{rounded.stage}"
  stage-styled:
    backgroundColor: "{colors.stage-styled}"
    rounded: "{rounded.stage}"
  stage-wildcard:
    backgroundColor: "{colors.stage-wildcard}"
    rounded: "{rounded.stage}"
  group:
    backgroundColor: "{colors.label-tape}"
    rounded: "{rounded.md}"
    padding: "2px 16px"
  notice:
    backgroundColor: "{colors.tape-recessed}"
    rounded: "{rounded.sm}"
    padding: "12px 14px"
  notice-error:
    backgroundColor: "{colors.alert-tape}"
  sheet:
    backgroundColor: "{colors.label-tape}"
    textColor: "{colors.label-ink}"
    rounded: "{rounded.sheet}"
  toast:
    backgroundColor: "{colors.woven-black}"
    textColor: "{colors.thread}"
    rounded: "{rounded.md}"
    padding: "6px 6px 6px 16px"
    height: "52px"
  toast-error:
    backgroundColor: "{colors.alert-strong}"
    textColor: "{colors.thread}"
---

# Design System: Wardrobe HQ

## Overview

**Creative North Star: "The Garment Care Label"**

Wardrobe HQ is built from the materials of the label sewn into a collar: cool white label tape, plain printed ink, a woven black band stitched along one edge, and a tiny vocabulary of care symbols that say everything about how a garment is doing. The app is used one-handed in front of a closet, so the system is quiet and dense in the way a label is dense. It says little, every mark carries meaning, and there is almost no decoration.

The ground is a cool near-white tape (never cream). Type is the system sans, set like label print, with garment IDs in tabular figures. Black ink is reserved for what you can act on. One blue, rinse blue, means "in the wash". Garment state is spoken with two care glyphs, a hanger for on the rack and a washtub for in the wash, and anything unconfirmed falls back to a dashed outline. The woven tab bar sits at the bottom with off-white thread type and a dashed stitch line just inside its top edge.

The Today screen's dressed figure is the signature: one whole person per stage, each garment drawn where it is worn over a hairline body outline, with the care toggles on side rails beside it. Each style (Safe, Styled, Wildcard) gets its own faint stage tint. Dark mode keeps the same structure, with ink and tape inverted and the woven band going deeper than the ground.

**Key Characteristics:**
- Cool label-tape ground, plain system-sans label print, tabular IDs.
- Ink black is the only action colour; rinse blue is the only garment-state colour.
- State is carried by care glyphs and line form (solid, dashed), never by hue alone.
- A woven black tab bar with thread-coloured type and a dashed seam.
- Flat surfaces separated by tone and hairline rules; shadow only where something floats.
- Generous 44px touch targets throughout; a single 560px column.

## Colors

A cool, nearly colourless label palette: tape whites and greys, one ink, one rinse blue, and a woven black band, with faint per-style tints on the stage.

### Primary
- **Label Ink** (label-ink): All primary text and every actionable fill. The primary button, the selected style tab's underline, checkbox accent and spinner head all use it. In dark mode it inverts to a near-white (#eef0f3) and the primary button's text becomes the dark ground (on-ink #0f1013).

### Secondary
- **Rinse Blue** (rinse-blue) with **Rinse Tape** (rinse-tape): The single state colour, and it means only "in the wash". A garment in the wash shows its washtub glyph in rinse blue on a rinse-tape chip. Dark mode lifts it to #8eaeff on #1d2740.
- **Rinse on Woven** (rinse-on-woven): The lighter rinse used on the woven black band, for the count of garments in the wash next to the Laundry tab. It is the same value in both modes because the band is always dark.

### Neutral
- **Ground** (ground): The app background behind everything, including the sticky top bar.
- **Label Tape** (label-tape): Raised surfaces: secondary buttons, inputs, care toggles, grouped lists, sheets.
- **Recessed Tape** (tape-recessed): Wells and tracks: segmented control track, search field, notices, offline bar, pressed state of secondary buttons.
- **Rule** (rule): 1px hairlines between list rows, settings sections and sheet footers; the borders of tape controls; the sheet grip.
- **Ink Secondary / Tertiary** (ink-secondary, ink-tertiary): Secondary text (rail names, field labels, header icons) and tertiary text (IDs, meta lines, unselected style tabs, dashed unconfirmed outlines).
- **Woven Black** (woven-black) with **Thread** and **Thread Dim** (thread, thread-dim): The tab bar and toasts. Active tab and toast text in thread; inactive tabs and the dashed seam in thread-dim.
- **Stage Tints** (stage-safe, stage-styled, stage-wildcard): The background of each style's figure stage: cool grey, a faint sage, a faint mauve. Tints only, never saturated.
- **Figure Line** (figure-line): The hairline body outline the garments are worn over.
- **Art Line** (art-line): Outline colour of every generated garment illustration, inherited as currentColor. In dark mode it is a mid grey (#646975), not a light line, so outlines don't glow against the dark stage.
- **Alert** (alert, alert-tape, alert-strong): Error notices and destructive or failed text only, never a garment state. Alert Strong is the error toast's fill, with thread text, in both modes.

### Named Rules
**The One Ink Rule.** Label ink is the only fill for an actionable control. Nothing else is filled black, and no other hue is used to mean "press this".

**The Rinse Means Wash Rule.** Rinse blue means "in the wash" and nothing else: the washtub care toggle, and the count of garments in the wash on the tab bar (rinse-on-woven). Focus, caret and selection use ink and tape, never rinse.

**The Never Cream Rule.** The ground and tapes stay cool and neutral. Warmth appears only in the thread colour of the woven band.

## Typography

**Body Font:** the system sans stack (-apple-system, SF Pro Text, system-ui, Segoe UI, Roboto, Helvetica Neue, Arial)
**Label Font:** the same stack, with tabular figures for IDs and counts

**Character:** Plain printed label type. One family, separated by weight and size rather than by pairing; headings tighten slightly, labels stay neutral. The root size is 17px, so rem values scale from 17.

### Hierarchy
- **Headline** (700, 1.5rem, 1.15, -0.02em): The screen heading at top left: the date on Today, the screen name elsewhere.
- **Title** (650, 1.2rem, -0.01em): Sheet titles, section headings and empty-state titles.
- **Title Small** (650, 1rem): Minor headings inside sheets and settings.
- **Body** (400, 17px, 1.4): Everything else. Rationale under the stage at 0.95rem; list row titles at 0.95rem clamped to two lines.
- **Control** (600, 0.95rem): Buttons and style tabs. Small buttons and segmented options drop to 0.875rem.
- **Label** (600, 0.85rem, ink-secondary or ink-tertiary): Field labels, group titles and sub-heads. Sentence case, no tracking.
- **Label ID** (400, 0.78rem, tabular figures, ink-tertiary): Garment IDs such as XX-001 and meta lines, set like printed label lines.
- **Tab Label** (600, 0.72rem): Woven tab bar labels; the laundry count beside its icon at 0.68rem, 700, tabular.

### Named Rules
**The Printed Line Rule.** Garment IDs, counts and dates in meta lines use tabular figures (`font-variant-numeric: tabular-nums`) so they read like a printed label.

**The Sentence Case Rule.** Labels and section titles are sentence case at normal tracking. There is no uppercase, letter-spaced label tier.

## Layout

A single centred column, max 560px wide, with a 16px side gutter. The top bar is sticky on the ground colour (8px plus safe-area top, 16px sides). The woven tab bar is fixed to the bottom at 58px plus the safe-area inset, and content pads beneath it.

Spacing steps are 4, 8, 10, 12, 16, 20 and 24px. Stacks use 20px between blocks and 10px inside a block; rows use 8 to 12px gaps. List rows are at least 64px tall with 1px rule dividers and no divider after the last row.

Today is a horizontal snap pager: each style is a full-width page with `scroll-snap-stop: always`, so one swipe moves one fit. The stage height is `clamp(380px, 58dvh, 600px)`; the figure is centred with a width derived from that height (height minus 48px, divided by 2.6), and the two rails split the remaining width. A fit always fits its stage; nothing scrolls inside it. Actions sit directly under the stage: the primary button takes 1.4 shares, the secondary 1 share, the overflow icon button a fixed 44px.

Every interactive element is at least 44px (`--tap`). The same layout serves desktop, centred in the column.

## Elevation & Depth

Flat by default. Depth comes from tone: the ground, the white label tape lifted on it, the recessed tape for tracks and wells, and 1px rules. Shadows are kept to elements that sit on top of something else.

### Shadow Vocabulary
- **Segment lift** (`box-shadow: 0 1px 2px rgb(0 0 0 / 10%), 0 1px 1px rgb(0 0 0 / 4%)`): The selected option in a segmented control.
- **Rail chip** (`box-shadow: 0 1px 2px rgb(0 0 0 / 8%)`): Round care toggles floating on the tinted stage.
- **Sheet** (`box-shadow: 0 -8px 30px rgb(0 0 0 / 18%)`): Bottom sheets, over a `rgb(10 12 16 / 42%)` backdrop.
- **Toast** (`box-shadow: 0 8px 24px rgb(0 0 0 / 22%)`): Woven toasts above the tab bar.

### Named Rules
**The Tone Before Shadow Rule.** Separate surfaces with tape tone and hairline rules first. A shadow is allowed only when the element floats over other content.

## Shapes

Softly rounded, label-tape corners. Controls are 12px, inputs and small controls 10px, grouped lists and toasts 14px, sheets 20px on the top corners only, and the figure stage 22px. Care toggles on the stage rails are fully round. Borders are 1px rule hairlines.

Line form carries state. A solid outline is a confirmed garment; a dashed outline (1.5px dashed ink-tertiary on a swapped piece, dashed border on an unconfirmed care toggle) is provisional; a struck line marks a cancelled history entry. The tab bar's 1px dashed stitch line repeats this vocabulary as a sewn seam.

### Named Rules
**The Dashed Means Provisional Rule.** A dashed line means "not yet confirmed" or "changed from the plan", or it is the tab bar's seam. Don't use dashes as plain decoration.

## Components

### Buttons
Plain, firm and tappable.
- **Shape:** gently rounded (12px), 44px minimum height, 18px side padding.
- **Primary:** label-ink fill, on-ink text, 600 weight. One per view, for the committing action (for example "Wore this").
- **Secondary:** label-tape fill with a 1px rule border and ink text.
- **Quiet:** no fill or border, 10px side padding.
- **Small:** 36px tall, 12px padding, 10px radius, 0.875rem.
- **Pressed:** scales to 0.98 over 120ms on the ease-out curve; secondary darkens to recessed tape, primary drops to 0.88 opacity. Disabled is 0.4 opacity. There are no hover styles; this is a touch interface.
- **Focus:** a 2px ink outline at 2px offset, set globally; on the woven band (tab bar, toasts) the ring is thread so it stays visible. The caret is ink; text selection is recessed tape behind ink.

### Care Toggle (signature)
The app's whole state vocabulary in a 44px switch.
- **On the rack:** a hanger glyph in ink on label tape, with a 1px rule border.
- **In the wash:** a washtub glyph in rinse blue on rinse tape, border transparent.
- **Unconfirmed:** a hanger in ink-tertiary, with a dashed ink-tertiary border and no fill. It counts as not available.
- **On the stage rails:** fully round, no border, care-bg fill (white in light mode, #2b2e35 in dark) with the rail chip shadow, the garment's short name below in ink-secondary at 0.75rem.
- Pressed scales to 0.94; colours transition over 150ms.

### Segmented Control
- **Style:** recessed-tape track, 11px radius, 3px padding, 2px gap.
- **State:** the selected option becomes a label-tape chip (9px radius) with the segment lift shadow and ink text; the others are ink-secondary.

### Style Tabs (Today)
Three equal text tabs, Safe, Styled and Wildcard, with no container. Unselected tabs are ink-tertiary; the selected tab is ink with a 2px ink underline spanning the middle third.

### Inputs / Fields
- **Style:** label tape, 1px rule border, 10px radius, 10px 12px padding, 44px tall, 16px text (prevents iOS zoom).
- **Search:** recessed-tape well with a 12px radius and no border, search icon in ink-tertiary; focus draws the 2px ink outline around the whole well (1px offset).
- **Labels:** 0.85rem, 600, ink-secondary, 6px above the field.
- **Checkbox:** 22px, ink accent.

### Lists and Groups
Rows are at least 64px with a 1px rule beneath and a 56px garment illustration at the left. Grouped lists sit on a label-tape card (14px radius, 2px 16px padding) with a group title above it.

### Notices
Inline notices are recessed tape with a 10px radius and 12px 14px padding; errors switch to alert tape. Stale-data lines use the same recessed treatment in ink.

### Navigation
- **Tab bar:** woven black, fixed to the bottom, 58px tall, items capped at 180px wide. Icon above a 0.72rem label. Inactive items are thread-dim; the active item is thread.
- **Seam:** a 1px dashed line in thread-dim at 70% opacity, 5px inside the top edge and 10px from each side.
- **Count:** the laundry count sits top right of its icon in rinse-on-woven (0.68rem, 700, tabular), with no badge shape.
- **Top bar:** headline at left, icon buttons (refresh, settings) in ink-secondary at right.

### Sheet
A native dialog that rises from the bottom (220ms ease-out from 32px below). Label tape, 20px top corners, a 36 by 5px grip in rule colour, the title at left with a close icon button, and a sticky footer for the committing action.

### Toast
A woven-black strip above the tab bar, 14px radius, thread text, with an optional action (such as Undo) and a 44px dismiss button. The action is thread, 700 weight and underlined (3px offset); it is never blue. Error toasts switch the fill to alert-strong and keep thread text. Rises in over 200ms.

### Dressed Figure Stage (signature)
A tinted, 22px-radius stage holding one complete fit. A hairline body outline in figure-line sits behind the garments. Each garment illustration is placed where it is worn, its outline drawn in art-line through `currentColor`. A garment swapped from the planned fit gets a dashed ink-tertiary outline. The stage settles in over 240ms from 0.985 scale. Empty stages use the same tint and radius with a 40px hanger glyph in ink-tertiary.

### Icons
A single inline-SVG set on a 24px grid: 1.8 stroke, round caps and joins, no fill, `currentColor`, 22px by default. The hanger and washtub are care symbols, and the tab bar reuses them (shirt for Today, hanger for Closet, washtub for Laundry).

## Do's and Don'ts

### Do:
- **Do** fill only actionable controls with label ink, and keep one primary button per view.
- **Do** show garment availability with the hanger or washtub glyph inside a 44px care toggle, with rinse blue only for in the wash.
- **Do** drop to dashed line form for anything unconfirmed or changed from the plan.
- **Do** set garment IDs (for example XX-001) and counts in tabular figures at the label-id size.
- **Do** separate surfaces with tape tone and 1px rules before reaching for a shadow.
- **Do** give every tap target at least 44px and keep the layout to the 560px column.
- **Do** draw garment illustrations as SVG whose outlines inherit art-line through `currentColor`, and treat them as decorative wherever the garment's name is shown as text.

### Don't:
- **Don't** use a cream or warm ground; label tape stays cool.
- **Don't** use rinse blue as decoration, an accent, a link colour, a focus ring or a selection colour.
- **Don't** signal garment state by hue alone; the glyph and line form carry it.
- **Don't** add uppercase, letter-spaced labels above headings, or badge pills for counts.
- **Don't** wrap a fit in stacked outfit cards or thumbnail grids; a fit is one figure on one stage.
- **Don't** let content scroll inside the stage; a fit always fits.
- **Don't** add hover-only affordances; pressed states and focus rings carry interaction.
