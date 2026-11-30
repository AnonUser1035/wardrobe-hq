---
name: Wardrobe HQ
description: Today's outfit as one dressed figure in a calm native phone-app frame, with one italic serif voice for titles.
colors:
  ink: "#1c1c1e"
  ink-secondary: "#48484a"
  ink-tertiary: "#737378"
  on-ink: "#ffffff"
  wash-navy: "#23406e"
  ground: "#f3f3f5"
  surface: "#ffffff"
  fill: "#e8e8ec"
  rule: "#e2e2e6"
  press: "rgb(28 28 30 / 0.06)"
  art-line: "#2b2e35"
  figure-line: "#c4c4ca"
  seg-thumb: "#ffffff"
  scrim: "rgb(10 12 16 / 40%)"
  ink-dark: "#f2f2f4"
  ink-secondary-dark: "#c3c4c9"
  ink-tertiary-dark: "#8e8f95"
  on-ink-dark: "#0f1013"
  wash-navy-dark: "#a4bae6"
  ground-dark: "#0f1013"
  surface-dark: "#1c1d21"
  fill-dark: "#2a2b31"
  rule-dark: "#2c2d33"
  press-dark: "rgb(242 242 244 / 0.07)"
  art-line-dark: "#8b909b"
  figure-line-dark: "#3d3e45"
  seg-thumb-dark: "#44454c"
typography:
  display:
    fontFamily: "Newsreader, \"Newsreader Fallback\", Georgia, \"Times New Roman\", serif"
    fontSize: "1.8rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "Newsreader, \"Newsreader Fallback\", Georgia, \"Times New Roman\", serif"
    fontSize: "1.5rem"
    fontWeight: 400
    lineHeight: 1.15
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "1.15rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.4
  body-small:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 500
    lineHeight: 1.4
  label-meta:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 400
    fontFeature: "tnum"
  label-tab:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 500
rounded:
  panel: "14px"
  group: "12px"
  control: "10px"
  seg-track: "9px"
  seg-thumb: "7px"
spacing:
  hair: "2px"
  xs: "4px"
  sm: "8px"
  md: "10px"
  lg: "14px"
  gutter: "16px"
  xl: "20px"
  tap: "44px"
  bar: "58px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "{spacing.tap}"
  button-primary-active:
    backgroundColor: "{colors.ink-secondary}"
  button-primary-disabled:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink-tertiary}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "{spacing.tap}"
  button-secondary-active:
    backgroundColor: "{colors.fill}"
  button-quiet:
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.control}"
    padding: "0 6px"
    height: "{spacing.tap}"
  button-small:
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "36px"
  icon-button:
    rounded: "{rounded.control}"
    size: "{spacing.tap}"
  care-toggle:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    size: "{spacing.tap}"
  care-toggle-wash:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.wash-navy}"
    rounded: "{rounded.control}"
    size: "{spacing.tap}"
  care-toggle-unconfirmed:
    textColor: "{colors.ink-tertiary}"
  segmented:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.seg-track}"
    padding: "2px"
  segmented-selected:
    backgroundColor: "{colors.seg-thumb}"
    textColor: "{colors.ink}"
    rounded: "{rounded.seg-thumb}"
    height: "36px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
    height: "{spacing.tap}"
  search-field:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink-tertiary}"
    rounded: "{rounded.control}"
    padding: "0 10px"
  list-group:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.group}"
    padding: "0 14px"
  list-row:
    textColor: "{colors.ink}"
    padding: "8px 0"
    height: "64px"
  stage:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    height: "clamp(380px, 58dvh, 600px)"
  sheet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
  toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.group}"
    padding: "6px 6px 6px 16px"
    height: "52px"
  tab-bar:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink-tertiary}"
    typography: "{typography.label-tab}"
    height: "{spacing.bar}"
  tab-bar-active:
    textColor: "{colors.ink}"
---

# Design System: Wardrobe HQ

## Overview

**Creative North Star: "The Fitting Room in a Phone"**

Wardrobe HQ looks like an app that shipped with the phone: a light grey ground, white panels with moderate corners, system sans on everything you can tap, iOS segmented controls and inset grouped lists. Into that quiet native frame goes exactly one borrowed voice, the italic Newsreader serif from the owner's personal site, used for screen and sheet titles only. The result sits deliberately between two rejected extremes the owner named: not "bubbly" pills and tinted strips, and not a letterhead restyle with serif on every control.

The centre of gravity is the Today stage: one white rounded panel holding one dressed figure, garments drawn as flat SVG illustrations over a faint body outline, with availability controls in rails at either side. Everything else on screen is subordinate to that figure. Density is low and deliberate: few boxes, little text, one decision per screen.

Colour is almost absent. Ink is the only action colour; a single navy means "in the wash" and nothing else. State is always shown in line form (a hanger or a washtub glyph, a dashed outline) so it never depends on hue alone. Dark mode mirrors every role.

**Key Characteristics:**
- Native phone-app structure: grey ground, white panels, hairline rules, 44px tap targets.
- One serif voice: italic Newsreader 400 for screen titles, sheet titles and empty-stage titles.
- Ink (#1c1c1e) is the only action colour; navy is reserved for "in the wash".
- Care glyphs (hanger, washtub) carry availability state as line drawings.
- Flat surfaces; shadow only on the segmented thumb and the toast.
- Mixed corners: 14px panels, 12px groups, 10px controls, 9/7px segmented.

## Colors

A neutral greyscale with a single functional navy; colour in the UI chrome is a signal, never decoration. Garment illustrations are the only place colour runs free.

### Primary
- **Ink** (`ink`): the only action colour. Fills the primary button ("Wore this"), the toast, the active tab, the active style-tab underline, the focus ring, checkbox accents and the available care glyph. In dark mode it inverts to near-white (`ink-dark`) and primary buttons read light-on-dark with `on-ink-dark` text.

### Secondary
- **Wash Navy** (`wash-navy`): means "in the wash" and only that. It colours the washtub care toggle (glyph and border), the laundry count beside the Laundry tab, and the dashed outline around a swapped piece on the stage. Dark mode lifts it to a soft periwinkle (`wash-navy-dark`) for contrast.

### Neutral
- **Ground** (`ground`): the page, the sticky top bar and the tab bar.
- **Surface** (`surface`): every panel: the stage, list groups, sheets, inputs, secondary buttons, care toggles.
- **Fill** (`fill`): recessed wells: segmented tracks, the search field, the offline bar, disabled primary buttons, text selection.
- **Rule** (`rule`): hairline separators, button and toggle borders, the sheet grip, the tab-bar top edge.
- **Ink Secondary** (`ink-secondary`): supporting text, field labels, group titles, rail labels, inactive segment text.
- **Ink Tertiary** (`ink-tertiary`): meta text, placeholders, inactive tabs, quiet icons, the unconfirmed care toggle's dashed border.
- **Press** (`press`): the translucent pressed state on icon buttons.
- **Art Line** (`art-line`): outline colour of every garment illustration (through `currentColor` on `.art`).
- **Figure Line** (`figure-line`): the faint mannequin outline behind the dressed figure.
- **Scrim** (`scrim`): the sheet backdrop, same in both schemes.

### Named Rules
**The One Action Colour Rule.** Anything you can act on is ink, white-with-a-rule, or plain text. No second accent is ever introduced for buttons, links or selection.

**The Wash Means Navy Rule.** Navy appears only where something is in the wash (toggle, count, swapped outline). If a navy element does not mean "in the wash", it is wrong.

**The Line, Not Hue Rule.** Every state change also changes form: hanger vs. washtub glyph, solid vs. dashed border. Colour reinforces; it never carries state alone.

## Typography

**Display Font:** Newsreader italic 400 (self-hosted OFL woff2, with a metric-matched "Newsreader Fallback" built on Times New Roman, then Georgia)
**Body Font:** the platform system sans (-apple-system / SF Pro Text, system-ui, Segoe UI, Roboto, Helvetica Neue, Arial)

**Character:** a quiet native sans does all the work; a single italic book serif gives each screen its name, like a handwritten title on a fitting-room card.

### Hierarchy
- **Display** (Newsreader italic 400, 1.8rem, 1.15, -0.015em): every `h1`: the Today date heading, screen titles (Closet, Laundry, Settings). Item detail uses a smaller step (1.55rem) and the sign-in mark a larger one (2.2rem).
- **Headline** (Newsreader italic 400, 1.5rem): sheet titles ("Wore this") and, at 1.45rem, empty-stage titles ("Nothing in the wash").
- **Title** (system sans 600, 1.15rem, 1.25, -0.01em): plain `h2` section headings outside sheets and empty stages.
- **Body** (system sans 400, 17px, 1.4): default text; list-row titles at 0.95rem; small copy at 0.875rem.
- **Label** (system sans 500, 0.85rem): field labels, segmented options, group titles above inset panels, including Settings sections (600).
- **Meta** (system sans 400, 0.8rem, tabular numerals): IDs such as "XX-001", counts, row metadata, the saving indicator.
- **Tab label** (system sans 500, 0.72rem): tab-bar captions; style tabs (Safe / Styled / Wildcard) are larger at 1.05rem, 600 when selected.

### Named Rules
**The One Serif Voice Rule.** Newsreader italic is for titles that name a screen, a sheet or an empty stage. It never appears on a button, tab, label, field or list row.

**The Sentence Case Rule.** No uppercase tracking labels anywhere; small headings are sentence case in `ink-secondary` or `ink-tertiary`.

## Layout

A single phone column, max 560px, centred on wider screens; the desktop view is the same column, not a reflowed grid. Side gutter is 16px. A sticky top bar (ground, 12px plus safe-area top padding) holds the serif title at left and quiet 44px icon buttons at right. A fixed tab bar (58px plus safe-area bottom) sits on a hairline at the bottom; content pads above it.

Vertical rhythm uses a small set of gaps: 20px between major blocks, 14px inside a Today page, 10px in tight stacks and rows, 8px between action buttons, 4–6px between a label and its field. Tap targets are 44px minimum; list rows are 64px, menu and swap rows 56px.

Today is a horizontal scroll-snap pager, one fit per full-width page, bleeding to the screen edge (`margin: 0 -16px`) so each page re-applies the gutter. The stage height is `clamp(380px, 58dvh, 600px)`; the figure width derives from it (`(stage height - 48px) / 2.6`) and the two side rails share the remaining width. Below the stage, the action row is primary (flex 1.4), secondary (flex 1) and a 44px more button.

Sheets rise from the bottom, max 560px wide and 88dvh tall, with a sticky footer for their primary action.

## Elevation & Depth

Flat by default. Depth is tonal: white surfaces on a grey ground, fill-coloured wells recessed below them, hairline rules between rows. There are exactly two shadows in the system, and both belong to native idioms.

### Shadow Vocabulary
- **Segmented thumb** (`box-shadow: 0 1px 2px rgb(0 0 0 / 12%), 0 0 0 0.5px rgb(0 0 0 / 4%)`; dark: `0 0 0 0.5px rgb(255 255 255 / 8%)`): lifts the selected segment off its track.
- **Toast** (`box-shadow: 0 8px 24px rgb(0 0 0 / 18%)`): floats the ink toast above content and tab bar.

The sheet has no shadow; it is separated by its scrim.

### Named Rules
**The Two Shadows Rule.** Only the segmented thumb and the toast cast shadows. Panels, cards, buttons and the stage stay flat.

## Shapes

Moderate, mixed corners: never square, never pill. Panels that frame content (the stage, sheet tops, empty stages) use 14px; inset list groups, fact panels, settings sections, the availability row and toasts use 12px; every control (buttons, inputs, selects, search field, care toggles, icon buttons, notices) uses 10px; the segmented track is 9px with a 7px thumb. Sheets round only their top corners.

Borders are 1px hairlines in `rule`; secondary buttons, inputs and care toggles carry one, primary buttons take ink. Dashed borders are a state signal: a dashed `ink-tertiary` border marks an unconfirmed care toggle, a dashed navy outline marks a swapped piece.

Icons are 24-unit line drawings, 1.4 stroke, round caps and joins, drawn in `currentColor`. The hanger and washtub are the app's state vocabulary and also its tab icons.

## Components

### Buttons
Plain and native: a solid ink slab or a white tile with a hairline.
- **Shape:** gently rounded (10px), 44px tall, 18px side padding, system sans 600 at 0.95rem.
- **Primary:** ink fill, `on-ink` text, ink border. One per decision ("Wore this", "Save").
- **Secondary:** surface fill, ink text, 1px `rule` border ("Another").
- **Quiet:** transparent, `ink-secondary` text, 500 weight, 6px padding.
- **Small:** 36px tall, 12px padding, 0.875rem.
- **Pressed:** scales to 0.98 over 120ms on `cubic-bezier(0.16, 1, 0.3, 1)`; secondary fills with `fill`, primary shifts to `ink-secondary`.
- **Focus:** 2px ink outline, 2px offset (global `:focus-visible`).
- **Disabled:** primary becomes a `fill` slab with `ink-tertiary` text; others drop to 40% opacity.
- **Icon button:** 44px square, transparent, 10px corners, `press` fill when pressed.
- **Link:** ink text with a `ink-tertiary` underline at 3px offset.

### Care Toggle (signature)
The availability switch: a 44px rounded square holding a 22px care glyph.
- **Available:** hanger glyph in ink, `rule` border, surface fill.
- **In the wash:** washtub glyph, navy glyph and navy border.
- **Unconfirmed:** hanger in `ink-tertiary` with a dashed `ink-tertiary` border.
- **Press:** scale 0.95; colour and border transition over 150ms.
- Used in the Today rails (above a two-word label) and at the right of Closet rows.

### Segmented Control
iOS-style: a `fill` track (9px, 2px padding, 2px gap) with 36px options in `ink-secondary` 500 at 0.85rem. The selected option sits on a `seg-thumb` tile (7px corners) in ink 600 with the thumb shadow.

### Style Tabs
Text tabs for Safe / Styled / Wildcard: 1.05rem, `ink-tertiary` 500 at rest, ink 600 when selected, marked by a 22×2px ink underline. Outer tabs align to the column edges.

### Inputs / Fields
- **Style:** surface fill, 1px `rule` border, 10px corners, 10px 12px padding, 44px minimum, 16px text (prevents iOS zoom).
- **Select:** same box, native appearance removed, a thin `ink-tertiary` chevron at right.
- **Search:** a `fill` well with a leading search icon and borderless input; focus draws a 2px ink outline around the whole well.
- **Labels:** 0.85rem 500 `ink-secondary`, 6px above the field.
- **Checkbox:** 22px, ink accent.

### Lists (Inset Grouped)
White `surface` panels, 12px corners, 14px side padding, rows separated by `rule` hairlines (the last row has none). Rows are 64px with a 12px gap: garment art at left, title (0.95rem, two-line clamp) and meta, control at right. Group titles sit outside and above the panel (6px gap, 4px inset) at 0.85rem 600 `ink-secondary`; titles never sit inside the panel. Fact panels use the same shell with a two-column `dt`/`dd` grid. Settings follows the same pattern: each section is a group title above a 12px white panel padded 12px 14px, and disclosure rows inside it are body weight (1rem, 400) separated by `rule` hairlines.

### Stage (signature)
A `surface` panel, 14px corners, `clamp(380px, 58dvh, 600px)` tall, holding the dressed figure over a `figure-line` mannequin. Pieces are tappable (scale 0.98 on press). The stage settles in on change (opacity 0.4 and scale 0.99 to rest, 240ms). The empty stage uses the same shell, centred, with a 40px `ink-tertiary` glyph and a serif headline.

### Sheet
A bottom sheet built on `<dialog>`: surface fill, 14px top corners, a 36×5px `rule` grip, serif italic title at 1.5rem with a close icon button, 20px body padding, a sticky footer above a hairline. Opens by rising 28px over 220ms; backdrop is `scrim`.

### Toast
An ink bar (12px corners, 52px tall) floating 10px above the tab bar, `on-ink` text at 0.9rem, an underlined 700-weight action ("Undo") and a 44px dismiss button at 60% opacity. Rises in over 200ms. Carries the toast shadow.

### Navigation
A fixed bottom tab bar on `ground` with a 1px `rule` top edge: three tabs (Today, Closet, Laundry), each a 22px line icon over a 0.72rem 500 caption. Inactive `ink-tertiary`, active ink; no pill or indicator. The Laundry count sits as a small navy tabular numeral at the icon's top right, not in a badge. The top bar carries the serif title and quiet `ink-tertiary` icon buttons.

### Notices
Surface panels with a `rule` hairline, 10px corners, 0.9rem `ink-secondary` text. Errors switch text and border to ink rather than introducing red.

## Do's and Don'ts

### Do:
- **Do** use ink (`ink`) for the single primary action on a screen and keep everything else white-with-a-hairline or plain text.
- **Do** reserve navy (`wash-navy`) for "in the wash": the washtub toggle, the laundry count, the swapped-piece outline.
- **Do** set screen, sheet and empty-stage titles in italic Newsreader 400; set everything you tap in the system sans.
- **Do** use 14px corners for content panels, 12px for inset groups and toasts, 10px for controls, 9/7px for segmented controls.
- **Do** show state in line form (hanger vs. washtub, solid vs. dashed border) as well as colour.
- **Do** keep tap targets at 44px minimum and inputs at 16px text.
- **Do** draw icons as 24-unit line glyphs at 1.4 stroke in `currentColor`, and garment outlines through `art-line`.
- **Do** give every colour role a dark value; dark mode mirrors every role.

### Don't:
- **Don't** use pills, badges, tinted strips or bubbly fully-rounded shapes (the rejected "too bubbly" direction).
- **Don't** put the serif on controls, labels or list rows, or add grid paper and letterhead ornament (the rejected "went a bit too far" direction).
- **Don't** add drop shadows to panels, cards, buttons or the stage; only the segmented thumb and the toast cast shadows.
- **Don't** introduce a second accent or a red error colour; errors use ink.
- **Don't** use navy for anything that does not mean "in the wash".
- **Don't** use uppercase tracked labels or eyebrow text above titles.
- **Don't** hard-code a colour in a component; route it through a role token so dark mode follows.
