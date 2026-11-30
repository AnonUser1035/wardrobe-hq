---
version: 1
slug: "src-screens-today-tsx"
primary_target: "src/screens/Today.tsx"
related_targets: ["src/styles.css","src/screens/Closet.tsx","src/screens/Laundry.tsx","src/screens/Reconcile.tsx"]
---

## Scope

Today screen of Wardrobe HQ (web PWA, iPhone first), plus the shell and the Closet, Laundry, Reconcile and Settings screens that inherit its world. Mode: Operate. Composition is pinned by the owner. The owner chose the visual direction from three rendered options (Editorial / Native / Hybrid) and picked Hybrid.

## Direction contract

THESIS: Today is a fitting: one whole dressed figure per page, set in a calm native phone-app frame, with one signature voice from the owner's own site. It is neither all-square nor all-rounded. It refuses the earlier extremes: bubbly pills, badges and tinted strips; and the over-literal letterhead with grid paper and serif on every control.

OWN-WORLD:
- Light grey ground #f3f3f5, white surfaces, fill #e8e8ec for wells and segmented tracks, hairline rules #e2e2e6.
- Ink #1c1c1e is the only action colour. Navy #23406e appears only for "in the wash": the washtub toggle and the laundry count.
- System sans for everything you tap. The one signature is italic Newsreader for screen and sheet titles (the date heading, "Wore this", item names).
- Corners: 14px on panels and sheets, 10px on controls and toggles, 7–9px on segmented controls. Lists are inset-grouped white panels with hairline separators.
- No tints, badges, pills, grid paper or drop shadows except the segmented thumb and toast.
- The care glyphs are line drawings: a hanger for available, a washtub for in the wash.
- Dark mode mirrors all of this.

STORY: The owner sees today's Safe fit as a dressed figure, swipes to Styled and Wildcard, flips any piece to the washtub (that fit leaves, the next eligible one takes its place, and Undo is offered), and taps Wore this.

FIRST VIEWPORT:
- Italic serif date heading at top left, with quiet refresh and settings icons.
- Safe / Styled / Wildcard text tabs, the active one in ink with a short underline.
- A white rounded stage (about 58% of the viewport) with the figure centred over a faint body outline.
- In two side rails, beside each piece, a care toggle above its two-word label.
- Wore this (ink) and Another (white) directly below the stage.
- A plain tab bar on a hairline.

FORM: seed: none (pinned). The owner chose "C · Hybrid" from rendered options, after saying "I don't want no rounded anything, and I also don't want all rounded things" and "Maybe use some inspirations online". References are Apple's own apps (inset grouped lists, segmented controls) and Indyx (serif headings over clean controls). The owner's composition pin is "each complete fit show up as one, and you could swipe between multiple completed fits … available or not available … sorta looks like a person's outline". Raises kept:
- State is shown in line form, not hue alone.
- One fit owns the stage.
- Ink is for actions only.
- A fit fits its stage.
- One decision per screen.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Real garment photos: none in v1. The illustrations are generated from descriptions.
