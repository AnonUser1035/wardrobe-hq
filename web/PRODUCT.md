# Product

<!-- impeccable:product-schema 1 -->

> The owner asked for autonomous work ("do everything autonomously … I just want to see a clean final product"). Facts marked *(inferred)* come from the build brief and conversation rather than an interview.

## Platform

web

## Users

One person: the wardrobe's owner. They use it on an iPhone, mostly as a home-screen app, while getting dressed: phone in one hand, standing in front of the closet, often in the morning *(inferred)*. Occasionally on a desktop browser.

## Product Purpose

Pick today's outfit in a few seconds from options prepared overnight by a ChatGPT scheduled task. Then record what was actually worn, which clothes went in the laundry, and what came back clean, so tomorrow's suggestions never include dirty clothes. Success: the owner picks an outfit without opening ChatGPT, and the app never shows something that's in the hamper.

## Positioning

The app does no styling of its own. It is a fast, honest window onto a private Google Sheet that a ChatGPT project curates. Its distinct job is live availability: every prepared outfit is rechecked against what's actually clean right now.

## Operating Context

- Outfits come in three styles, Safe, Styled and Wildcard, and each fit is a complete set of the owner's real garments (top, optional layer, bottom, shoes, belt). Socks and underwear are deliberately left out of the app.
- Garments have permanent IDs (e.g. XX-009) from the owner's sheet. There are about 120 active items, including groups of identical copies (tees).
- The laundry ritual: things get worn and tossed in the hamper, then a load gets washed and only part of the wardrobe comes back clean.
- Data lives in the owner's Google Sheet. The ChatGPT project remains the place for preferences and analysis.

## Capabilities and Constraints

- Availability is shown to the owner as binary, **available / not available**. Internally the app keeps "unconfirmed" (never assumed available) and "worn but still wearable" for the data contract and for ChatGPT.
- No AI calls in the app. Refresh re-reads the sheet; it never generates.
- Garment images are generated illustrations inferred from each description, labelled as not photos. No real photos in v1.
- Free tiers only: GitHub Pages, a Cloudflare Worker, Google Sheets.
- New garments and IDs are added through ChatGPT, not the app.

## Brand Commitments

- Name: Wardrobe HQ (home-screen name "Wardrobe").
- Today shows each complete fit as one unit, arranged like a person's outline, and you swipe between fits. Each piece has an available / not-available control at the side of the figure. *(Owner's words, binding.)*
- It must not look "vibe-coded": less text, fewer boxes, more deliberate. *(Owner's words.)*
- **Visual direction chosen by the owner** from three rendered options. They picked "C · Hybrid": native phone-app structure (10–14px corners, white panels on light grey, system sans for everything you tap) with the italic Newsreader serif heading from their personal site as the single signature. In their words, "I don't want no rounded anything, and I also don't want all rounded things". Rejected: the first rounded version ("too bubbly") and a full letterhead restyle ("went a bit too far").
- The owner's site isn't named in this public repository.

## Evidence on Hand

- The garment inventory is real (private, in the owner's sheet). Test fixtures use invented FX- garments.
- There are no photos, logos or brand assets beyond the generated app icon.

## Product Principles

1. Never show something that isn't available. Live availability beats the morning's suggestion.
2. One glance, one decision: a fit is judged as a whole person, not as a list of parts.
3. Record reality in one tap. If it takes more taps than a thought, it won't get recorded.
4. Say less. Labels only where the owner would otherwise hesitate.
5. Honest states: stale, empty, offline and failed saves are said plainly, never hidden.

## Accessibility & Inclusion

Large touch targets for one-handed use, and readable contrast in light and dark. Everything works with VoiceOver: illustrations are decorative wherever the item's name is shown as text.
