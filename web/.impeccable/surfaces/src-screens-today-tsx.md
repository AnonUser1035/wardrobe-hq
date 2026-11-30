---
version: 1
slug: "src-screens-today-tsx"
primary_target: "src/screens/Today.tsx"
related_targets: ["src/styles.css","src/screens/Closet.tsx","src/screens/Laundry.tsx","src/screens/Reconcile.tsx"]
---

## Scope

Today screen of Wardrobe HQ (web PWA, iPhone first). Mode: Operate. Owner-pinned composition; world assigned by the roll (unattended: the owner asked for autonomous work, so no decision page was served).

## Direction contract

THESIS: Today is a fitting, not a feed: one whole person per screen, each garment on the body where it is worn, swiped like turning in a mirror. It refuses the category default of stacked outfit cards with thumbnail grids, badges and tinted strips.

OWN-WORLD: The garment care label. Cool white label-tape ground (never cream), label-ink text in the system sans, garment IDs set like printed label lines in tabular figures. A woven-black tab bar is sewn along the bottom with off-white thread type. Black ink is the only action colour; rinse blue is the only state colour and always means "in the wash". The whole state vocabulary is two care glyphs, a hanger (on the rack) and a washtub (in the wash); unconfirmed pieces drop to dashed line form. Each style's stage carries its own faint tint.

STORY: The owner sees today's Safe fit as a dressed figure, swipes to Styled and Wildcard, flips any piece to the washtub (that fit leaves; the next eligible one takes its place, Undo offered), and taps Wore this.

FIRST VIEWPORT: Date heading top left with refresh and settings icons. Safe / Styled / Wildcard tabs directly under it. A full-width stage (about 60% of the viewport) with the figure centred over a hairline body outline. Piece controls (short name plus hanger/washtub glyph) in two side columns aligned to each piece's height. One line of rationale under the stage. Wore this (primary, black) and Another beside it. The tab bar sits at the bottom.

FORM: Grounded candidate 4 of 7 (textile care label), seed:6b0bee944e7db84f. Composition pinned by the owner, in their words: "each complete fit show up as one, and you could swipe between multiple completed fits. On the sides of each fit you can have the … options … just be available or not available … sorta looks like a person's outline". Raises:
- From the emission-line rail: state is carried in line form (dashed, struck), not hue alone.
- From the vertical media feed (competitive): one fit owns the stage, snap paging, controls on the side rails.
- From the warm consumer canon: ink black is reserved strictly for actionable controls.
- From the cassette j-card: a capacity rule; a fit always fits its stage, with no scrolling inside it.
- From airport wayfinding: one decision per screen.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Real garment photos: none in v1; illustrations are generated from descriptions.
