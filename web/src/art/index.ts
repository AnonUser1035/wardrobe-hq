export type { ArtInput, ArtKind, ArtPattern, ArtSleeve, ArtSpec } from "./types";
export { ART_KINDS, ART_KIND_LABELS, isArtKind } from "./types";
export { colorFromWords, contrastOn, isHex, luminance, mix, parseColorMentions, parseColors, safeHex, shade } from "./palette";
export type { ColorMention, ColorRole } from "./palette";
export { inferArt, inferKind } from "./infer";
export { escapeXml, renderGarmentSvg } from "./render";
export { GarmentArt } from "./GarmentArt";
export type { GarmentArtProps } from "./GarmentArt";
