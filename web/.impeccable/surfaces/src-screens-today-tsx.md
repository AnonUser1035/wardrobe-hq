---
version: 1
slug: "src-screens-today-tsx"
primary_target: "src/screens/Today.tsx"
related_targets: ["src/styles.css","src/screens/Closet.tsx","src/screens/Laundry.tsx","src/screens/Reconcile.tsx"]
---

## Scope

Today screen of Wardrobe HQ (web PWA, iPhone first), and the shared shell and the Closet, Laundry, Reconcile and Settings screens that inherit its world. Mode: Operate. Composition is pinned by the owner. The world is pinned by the owner to their personal site's style, so no roll was needed. Built unattended: the owner asked for autonomous work.

## Direction contract

THESIS: Today is a fitting set down like a document: one whole dressed figure per page on pattern-drafting paper, read like a well-set letter rather than a consumer app. It refuses rounded cards, pills, tints and floating chrome.

OWN-WORLD: The owner's letterhead world, carried into a working tool.
- Paper #faf8f5 and ink #1d2129, secondary #454a54, muted #6a6e78, hairline rule #d8d9de.
- Newsreader is the only face, self-hosted: roman 400–500, italic 400. Italic carries headings, dates and annotations.
- Corners are square everywhere (2px focus only). No shadows, gradients or tinted panels.
- Navy #23406e is printed annotation: counts, "in the wash" state, IDs.
- Crimson #c1121f is the single "you are here" marker: a small square under the active style and the active tab.
- The figure stands on faint pattern-drafting grid paper, the wardrobe counterpart of the ECG strip. The care glyphs stay as line drawings: a hanger means available, a washtub means in the wash.
- Dark mode uses the site's dark values.

STORY: The owner reads today's Safe fit as a dressed figure, swipes to Styled and Wildcard, flips any piece to the washtub (that fit leaves and the next eligible one takes its place, with Undo), and taps Wore this.

FIRST VIEWPORT:
- Date set in italic display at the top left, with quiet refresh and settings icons.
- The Safe / Styled / Wildcard text tabs, with a crimson marker under the active one.
- A full-width pattern-paper stage, about 58% of the viewport, with the figure centred and hairline-framed.
- A care glyph and an italic label in two side rails beside each piece.
- Wore this (solid ink rectangle) and Another (hairline rectangle) directly below.
- A paper tab bar on a hairline rule.

FORM: seed: none (pinned) — "Check out [the owner's site] to see what kind of visual style I've been enjoying recently, and let's see how we can make this look cleaner and more professional"; composition: "each complete fit show up as one, and you could swipe between multiple completed fits … available or not available … sorta looks like a person's outline". Raises carried from the previous round:
- State is shown in line form, not hue alone.
- One fit owns the stage.
- Ink is for actions only.
- A fit fits its stage.
- One decision per screen.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Real garment photos: none in v1. The illustrations are generated from descriptions.
