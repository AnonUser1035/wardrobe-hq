import type { ArtKind, ArtSpec } from "./types";
import { NEUTRAL_GRAY, contrastOn, isHex, luminance, outlineFor, safeHex, shade } from "./palette";

/**
 * Renders a garment illustration as a self-contained SVG string.
 *
 * Safety: every colour is validated as `#rrggbb` (anything else falls back to a
 * neutral gray), the jersey number must be 1–3 digits, the title is XML-escaped,
 * and all path data are constants in this file. The output is therefore safe to
 * inject with innerHTML.
 */

let seq = 0;

export function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;",
  );
}

interface Palette {
  p: string; // primary
  o: string; // outline
  s?: string; // secondary
  a?: string; // accent
  t?: string; // trim
  rib: string; // rib/trim fallback
  inside: string; // inside of garment (back of neck, hood lining)
  detail: string; // detail line colour
  light: boolean;
}

function resolve(spec: ArtSpec): Palette {
  const p = safeHex(spec.primary, NEUTRAL_GRAY);
  const light = luminance(p) > 0.3;
  const opt = (c: string | undefined) => (c !== undefined && isHex(c) ? c.toLowerCase() : undefined);
  const t = opt(spec.trim);
  return {
    p,
    // One label-ink outline for every garment (follows the theme via currentColor).
    o: "currentColor",
    s: opt(spec.secondary),
    a: opt(spec.accent),
    t,
    rib: t ?? shade(p, light ? -0.09 : 0.1),
    inside: shade(p, light ? -0.24 : -0.35),
    detail: outlineFor(p),
    light,
  };
}

// ---------- primitives ----------

const SW = 2.2;

function fillPath(d: string, fill: string, stroke: string, sw = SW, extra = ""): string {
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`;
}

function strokePath(d: string, stroke: string, sw = 1.4, opacity = 0.6, extra = ""): string {
  return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" opacity="${opacity}"${extra}/>`;
}

/** No hard offset shadows: garments sit flat, like print on a label. */
function dropShadow(_d: string): string {
  return "";
}

function groundShadow(cx: number, cy: number, rx: number): string {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="2.8" fill="#000000" opacity="0.13"/>`;
}

function circle(cx: number, cy: number, r: number, fill: string, stroke?: string, sw = 0.8): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ""}/>`;
}

function clipped(id: string, d: string, inner: string): string {
  if (!inner) return "";
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
}

// ---------- pattern fills (drawn inside a clip) ----------

function stripeColor(c: Palette): string {
  return c.s ?? c.a ?? shade(c.p, c.light ? -0.34 : 0.36);
}

function horizontalStripes(c: Palette, start: number, step: number, h: number, colors?: string[], max = 99): string {
  const cols = colors && colors.length ? colors : [stripeColor(c)];
  let out = "";
  let k = 0;
  for (let y = start; y < 100 && k < max; y += step) {
    out += `<rect x="0" y="${y.toFixed(1)}" width="100" height="${h}" fill="${cols[k % cols.length]}"/>`;
    k++;
  }
  return out;
}

function verticalStripes(c: Palette, step: number, w: number): string {
  const col = stripeColor(c);
  let out = "";
  for (let x = 2; x < 100; x += step) out += `<rect x="${x.toFixed(1)}" y="0" width="${w}" height="100" fill="${col}"/>`;
  return out;
}

function plaid(c: Palette): string {
  const band = c.s ?? shade(c.p, c.light ? -0.38 : 0.34);
  const thin = c.a ?? (c.light ? shade(c.p, -0.6) : shade(c.p, 0.6));
  let out = "";
  for (let x = 6; x < 100; x += 20) {
    out += `<rect x="${x}" y="0" width="9" height="100" fill="${band}" opacity="0.5"/>`;
    out += `<rect x="${x + 13}" y="0" width="1" height="100" fill="${thin}" opacity="0.55"/>`;
  }
  for (let y = 4; y < 100; y += 20) {
    out += `<rect x="0" y="${y}" width="100" height="9" fill="${band}" opacity="0.5"/>`;
    out += `<rect x="0" y="${y + 13}" width="100" height="1" fill="${thin}" opacity="0.55"/>`;
  }
  return out;
}

function allOverPrint(c: Palette): string {
  const cols = [c.a ?? contrastOn(c.p), c.s ?? shade(c.p, c.light ? -0.3 : 0.35), shade(c.p, c.light ? -0.5 : 0.55)];
  let out = "";
  let k = 0;
  for (let y = 8; y < 100; y += 11) {
    for (let x = (k % 2) * 6 + 4; x < 100; x += 12) {
      const col = cols[(x + y) % 3]!;
      out += `<circle cx="${x}" cy="${y}" r="2.3" fill="${col}"/><circle cx="${x + 2.6}" cy="${y + 2}" r="1.3" fill="${col}" opacity="0.8"/>`;
    }
    k++;
  }
  return out;
}

function chestGraphic(c: Palette, cx: number, cy: number, r = 8.5): string {
  const bg = c.a ?? contrastOn(c.p);
  const fg = c.p;
  return (
    circle(cx, cy, r, bg) +
    `<path d="M${cx - 5.5} ${cy + 4} L${cx - 1.5} ${cy - 3} L${cx + 1} ${cy + 0.5} L${cx + 3} ${cy - 2} L${cx + 6} ${cy + 4} Z" fill="${fg}"/>` +
    circle(cx + 3.5, cy - 4.5, 1.5, fg)
  );
}

function chestLogo(c: Palette, cx = 61, cy = 31): string {
  if (!c.a) return "";
  return `<rect x="${cx - 2.6}" y="${cy - 1.8}" width="5.2" height="3.6" rx="1.4" fill="${c.a}"/>`;
}

function jerseyNumber(c: Palette, spec: ArtSpec, y = 64): string {
  const color = c.s ?? c.a ?? contrastOn(c.p);
  const num = spec.number && /^\d{1,3}$/.test(spec.number) ? spec.number : "";
  if (!num) {
    return `<rect x="38" y="34" width="24" height="5" rx="2.5" fill="${color}"/><rect x="42" y="42" width="16" height="3" rx="1.5" fill="${color}" opacity="0.8"/>`;
  }
  const size = num.length > 2 ? 18 : 25;
  const edge = luminance(color) > 0.4 ? shade(color, -0.55) : shade(color, 0.55);
  return `<text x="50" y="${y}" text-anchor="middle" font-family="system-ui,-apple-system,'Helvetica Neue',Arial,sans-serif" font-weight="800" font-size="${size}" fill="${color}" stroke="${edge}" stroke-width="0.9" paint-order="stroke">${num}</text>`;
}

// ---------- tops ----------

const BODY_SHORT = "M38 12 Q50 21 62 12 L75 16 L90 31 L80 42 L71 36 L71 88 Q50 91 29 88 L29 36 L20 42 L10 31 L25 16 Z";
const BODY_LONG =
  "M38 12 Q50 21 62 12 L75 16 Q84 21 86 34 L91 72 L81 74 L72 42 L71 88 Q50 91 29 88 L28 42 L19 74 L9 72 L14 34 Q16 21 25 16 Z";
const BODY_TANK = "M37 11 L41 11 Q50 30 59 11 L63 11 Q64 27 72 33 L72 88 Q50 91 28 88 L28 33 Q36 27 37 11 Z";
const BACK_NECK = "M38 12 Q50 8.5 62 12 Q50 21 38 12 Z";
const CREW_RIB = "M38 12 Q50 21 62 12 L59.4 13.8 Q50 24.6 40.6 13.8 Z";
const SHORT_HEMS = ["M10 31 L20 42 L22.5 39.5 L12.5 28.5 Z", "M90 31 L80 42 L77.5 39.5 L87.5 28.5 Z"];
const LONG_CUFFS = ["M9 72 L19 74 L20.4 68.4 L9.7 66.4 Z", "M91 72 L81 74 L79.6 68.4 L90.3 66.4 Z"];
const HEM_BAND = "M29.2 82.5 Q50 85.5 70.8 82.5 L71 88 Q50 91 29 88 Z";

function bodyFor(kind: ArtKind, sleeve: ArtSpec["sleeve"]): { d: string; sleeve: "short" | "long" | "none" } {
  const fixedLong: ArtKind[] = ["longsleeve", "crewneck", "quarterzip", "fullzip", "hoodie", "jacket", "blazer"];
  if (fixedLong.includes(kind)) return { d: BODY_LONG, sleeve: "long" };
  const s = sleeve ?? (kind === "buttondown" ? "long" : "short");
  if (s === "none") return { d: BODY_TANK, sleeve: "none" };
  return s === "long" ? { d: BODY_LONG, sleeve: "long" } : { d: BODY_SHORT, sleeve: "short" };
}

function sleeveTwoTone(c: Palette, sleeve: "short" | "long" | "none"): string {
  if (!c.s || sleeve === "none") return "";
  const edge = sleeve === "short" ? 29.2 : 28.3;
  return (
    `<rect x="0" y="0" width="${edge}" height="100" fill="${c.s}"/>` +
    `<rect x="${100 - edge}" y="0" width="${edge}" height="100" fill="${c.s}"/>`
  );
}

function sleeveSeams(c: Palette, sleeve: "short" | "long" | "none"): string {
  if (sleeve === "none") return "";
  const d = sleeve === "short" ? "M27 16 Q29.2 26 29 36 M73 16 Q70.8 26 71 36" : "M26.8 16 Q28.6 28 28.3 41.5 M73.2 16 Q71.4 28 71.7 41.5";
  return strokePath(d, c.detail, 1.1, 0.45);
}

function sleeveEnds(c: Palette, sleeve: "short" | "long" | "none", band: boolean, bandColor: string): string {
  if (sleeve === "none") return "";
  const shapes = sleeve === "short" ? SHORT_HEMS : LONG_CUFFS;
  if (band) return shapes.map((d) => fillPath(d, bandColor, c.o, 1.2)).join("");
  const lines = sleeve === "short" ? "M12.5 28.5 L22.5 39.5 M87.5 28.5 L77.5 39.5" : "M9.7 66.4 L20.4 68.4 M90.3 66.4 L79.6 68.4";
  return strokePath(lines, c.detail, 1.1, 0.5);
}

function topPattern(spec: ArtSpec, c: Palette, kind: ArtKind): string {
  switch (spec.pattern) {
    case "stripes":
      if (kind === "buttondown") return verticalStripes(c, 6, 1.7);
      if (kind === "jersey") return horizontalStripes(c, 22, 13, 6.5);
      if (kind === "crewneck" || kind === "quarterzip" || kind === "fullzip" || kind === "hoodie" || kind === "jacket") {
        const cols = [c.s, c.a, c.t].filter((x): x is string => !!x);
        return horizontalStripes(c, 33, 5, 3, cols.length ? cols : undefined, 3);
      }
      return horizontalStripes(c, 19, 9, 4.2);
    case "plaid":
      return plaid(c);
    case "graphic":
      return kind === "buttondown" ? allOverPrint(c) : "";
    default:
      return "";
  }
}

function drawTop(spec: ArtSpec, c: Palette, id: string): string {
  const kind = spec.kind;
  const { d, sleeve } = bodyFor(kind, spec.sleeve);
  let out = "";

  // Hood sits behind the body.
  if (kind === "hoodie") {
    const hood = "M31 17 Q27.5 1.5 50 1 Q72.5 1.5 69 17 Q50 27 31 17 Z";
    out += dropShadow(hood) + fillPath(hood, c.p, c.o);
    out += fillPath("M37 14.5 Q38 5.5 50 5 Q62 5.5 63 14.5 Q50 22.5 37 14.5 Z", c.inside, c.o, 1.2);
  }

  out += dropShadow(d) + fillPath(d, c.p, c.o);

  const inner =
    (spec.pattern === "stripes" || spec.pattern === "plaid" ? "" : sleeveTwoTone(c, sleeve)) + topPattern(spec, c, kind);
  out += clipped(`${id}b`, d, inner);

  // Neck / collar
  const neckBack = sleeve === "none" ? "" : fillPath(BACK_NECK, c.inside, c.o, 1.2);
  switch (kind) {
    case "tshirt":
    case "longsleeve":
      if (sleeve === "none") {
        out += strokePath("M41 11 Q50 30 59 11", c.t ?? c.rib, 2.4, 1);
        out += strokePath("M63 11 Q64 27 72 33 M37 11 Q36 27 28 33", c.t ?? c.rib, 2, 0.9);
      } else {
        out += neckBack + fillPath(CREW_RIB, c.rib, c.o, 1.1);
      }
      out += sleeveSeams(c, sleeve) + sleeveEnds(c, sleeve, !!c.t, c.t ?? c.rib);
      if (spec.pattern === "graphic") out += chestGraphic(c, 50, 42);
      else if (spec.pattern !== "stripes" && spec.pattern !== "plaid") out += chestLogo(c);
      break;
    case "jersey": {
      const vTrim = c.t ?? c.s ?? contrastOn(c.p);
      if (sleeve !== "none") {
        out += fillPath("M39 12 L50 24 L61 12 Q50 14.5 39 12 Z", c.inside, c.o, 1.2);
        out += strokePath("M39 12 L50 24 L61 12", vTrim, 2.6, 1);
        // sleeve stripes
        out += clipped(
          `${id}s`,
          d,
          fillPath("M12.4 26 L24.4 38 L25.9 36.5 L13.9 24.5 Z", vTrim, "none", 0) +
            fillPath("M87.6 26 L75.6 38 L74.1 36.5 L86.1 24.5 Z", vTrim, "none", 0),
        );
        out += sleeveSeams(c, sleeve);
      } else {
        out += strokePath("M41 11 Q50 30 59 11", vTrim, 2.6, 1);
        out += strokePath("M63 11 Q64 27 72 33 M37 11 Q36 27 28 33", vTrim, 2.2, 1);
      }
      if (spec.pattern !== "stripes") out += jerseyNumber(c, spec);
      break;
    }
    case "polo": {
      const collar = c.t ?? shade(c.p, c.light ? -0.05 : 0.07);
      out += neckBack;
      out += sleeveSeams(c, sleeve) + sleeveEnds(c, sleeve, true, c.t ?? c.rib);
      out += fillPath("M47.8 16.5 L52.2 16.5 L52.2 31 L47.8 31 Z", c.p, c.o, 1.1);
      out += circle(50, 21.5, 1.05, c.o) + circle(50, 27, 1.05, c.o);
      out += fillPath("M38 12 L44.6 23.2 L50 16.6 Q44 15.6 38 12 Z", collar, c.o, 1.3);
      out += fillPath("M62 12 L55.4 23.2 L50 16.6 Q56 15.6 62 12 Z", collar, c.o, 1.3);
      if (spec.pattern !== "stripes" && spec.pattern !== "plaid") out += chestLogo(c, 61, 33);
      break;
    }
    case "buttondown": {
      const collar = c.t ?? c.p;
      out += neckBack;
      out += sleeveSeams(c, sleeve) + sleeveEnds(c, sleeve, sleeve === "long", c.t ?? c.p);
      out += strokePath("M50 16 L50 89", c.detail, 1.2, 0.55);
      for (const y of [29, 41, 53, 65, 77]) out += circle(50, y, 1.1, c.o);
      out += strokePath("M56 30 L64 30 L64 39 Q60 41 56 39 Z", c.detail, 1.1, 0.5);
      out += fillPath("M38 12 L42.6 24.2 L50 15.6 Z", collar, c.o, 1.4);
      out += fillPath("M62 12 L57.4 24.2 L50 15.6 Z", collar, c.o, 1.4);
      break;
    }
    case "crewneck":
      out += neckBack + fillPath("M38 12 Q50 21 62 12 L59 14.4 Q50 25.6 41 14.4 Z", c.rib, c.o, 1.2);
      out += sleeveSeams(c, sleeve);
      out += LONG_CUFFS.map((cd) => fillPath(cd, c.rib, c.o, 1.2)).join("") + fillPath(HEM_BAND, c.rib, c.o, 1.2);
      if (spec.pattern === "graphic") out += chestGraphic(c, 50, 45, 9.5);
      else if (spec.pattern !== "stripes" && spec.pattern !== "plaid") out += chestLogo(c, 61, 32);
      break;
    case "quarterzip":
    case "fullzip": {
      const metal = c.light ? "#4a4f57" : "#c9ccd1";
      out += sleeveSeams(c, sleeve);
      out += LONG_CUFFS.map((cd) => fillPath(cd, c.rib, c.o, 1.2)).join("") + fillPath(HEM_BAND, c.rib, c.o, 1.2);
      out += fillPath("M36.5 13.5 L36 5.5 Q50 8.6 64 5.5 L63.5 13.5 Q50 20 36.5 13.5 Z", c.t ?? c.rib, c.o, 1.4);
      out += strokePath("M36.4 9.4 Q50 12.8 63.6 9.4", c.detail, 1, 0.4);
      const end = kind === "quarterzip" ? 42 : 88.5;
      out += strokePath(`M50 7.4 L50 ${end}`, metal, 1.6, 1);
      out += `<rect x="48.5" y="10" width="3" height="6" rx="1.2" fill="${metal}" stroke="${c.o}" stroke-width="0.6"/>`;
      if (kind === "fullzip") out += strokePath("M33 63 L37 76 M67 63 L63 76", c.detail, 1.3, 0.55);
      if (spec.pattern === "graphic") out += chestGraphic(c, 61, 33, 4.5);
      else if (spec.pattern !== "stripes" && spec.pattern !== "plaid") out += chestLogo(c, 61, 30);
      break;
    }
    case "hoodie": {
      const string = c.t ?? c.a ?? (c.light ? shade(c.p, -0.4) : "#e9e6de");
      out += strokePath("M37 14.5 Q50 22.5 63 14.5", c.o, 1.4, 0.8);
      out += sleeveSeams(c, sleeve);
      out += LONG_CUFFS.map((cd) => fillPath(cd, c.rib, c.o, 1.2)).join("") + fillPath(HEM_BAND, c.rib, c.o, 1.2);
      out += strokePath("M33.5 59 L66.5 59 L70.5 78 L29.5 78 Z", c.detail, 1.3, 0.55);
      out += strokePath("M45.5 19 L44.5 34 M54.5 19 L55.5 34", string, 1.5, 1);
      out += circle(44.5, 34.6, 1, string) + circle(55.5, 34.6, 1, string);
      if (spec.pattern === "graphic") out += chestGraphic(c, 50, 45, 7.5);
      else if (spec.pattern !== "stripes" && spec.pattern !== "plaid") out += chestLogo(c, 50, 46);
      break;
    }
    case "jacket": {
      const metal = c.light ? "#4a4f57" : "#c9ccd1";
      out += sleeveSeams(c, sleeve);
      out += sleeveEnds(c, sleeve, true, c.rib) + fillPath(HEM_BAND, c.rib, c.o, 1.2);
      out += fillPath("M37 13 L32 4.5 L44 7.5 L50 14 L56 7.5 L68 4.5 L63 13 Q50 20 37 13 Z", c.t ?? shade(c.p, c.light ? -0.1 : 0.08), c.o, 1.4);
      out += strokePath("M50 14 L50 88.5", metal, 1.5, 1);
      out += strokePath("M27.5 23 Q50 27 72.5 23", c.detail, 1.1, 0.4);
      out += fillPath("M31.5 62 L41.5 62 L41.5 66.5 L31.5 66.5 Z", shade(c.p, c.light ? -0.1 : 0.08), c.o, 1);
      out += fillPath("M58.5 62 L68.5 62 L68.5 66.5 L58.5 66.5 Z", shade(c.p, c.light ? -0.1 : 0.08), c.o, 1);
      if (spec.pattern !== "stripes" && spec.pattern !== "plaid") out += chestLogo(c, 61, 31);
      break;
    }
    case "blazer": {
      const lapel = shade(c.p, c.light ? -0.1 : 0.09);
      out += sleeveSeams(c, sleeve);
      out += fillPath("M39.5 12 L50 43 L60.5 12 Q50 17 39.5 12 Z", "#f4f2ec", "#9a9a94", 1.1);
      out += strokePath("M50 17 L50 41", "#b9b9b2", 1, 0.8);
      out += fillPath("M38 12 L34.5 27.5 L50 47 L43.5 26 L40.2 12 Z", lapel, c.o, 1.3);
      out += fillPath("M62 12 L65.5 27.5 L50 47 L56.5 26 L59.8 12 Z", lapel, c.o, 1.3);
      out += strokePath("M35.4 24.6 L39.4 25.6 M64.6 24.6 L60.6 25.6", c.o, 1.1, 0.8);
      out += strokePath("M50 47 L50 88.5", c.detail, 1.2, 0.6);
      out += circle(50, 55, 1.5, shade(c.p, -0.4)) + circle(50, 65, 1.5, shade(c.p, -0.4));
      out += fillPath("M31 66.5 L42 66.5 L42 69.5 L31 69.5 Z", lapel, c.o, 1);
      out += fillPath("M58 66.5 L69 66.5 L69 69.5 L58 69.5 Z", lapel, c.o, 1);
      out += strokePath("M58 35.5 L66 34.5", c.o, 1.6, 0.7);
      break;
    }
    default:
      break;
  }
  // Re-stroke the silhouette so pattern fills never cover the outline.
  out += fillPath(d, "none", c.o);
  return out;
}

// ---------- bottoms ----------

const PANTS = "M28 8 L72 8 L75 92 L54.5 92 L50 37 L45.5 92 L25 92 Z";
const SWEATS = "M29 8 L71 8 L72.5 82 L54.5 84 L50 37 L45.5 84 L27.5 82 Z";
const SHORTS = "M27 12 L73 12 L78 58 L55 61 L50 39 L45 61 L22 58 Z";

function bottomPattern(spec: ArtSpec, c: Palette): string {
  switch (spec.pattern) {
    case "stripes":
      return verticalStripes(c, 7, 2.6);
    case "plaid":
      return plaid(c);
    case "graphic":
      return allOverPrint(c);
    default:
      return "";
  }
}

function drawBottom(spec: ArtSpec, c: Palette, id: string): string {
  const kind = spec.kind;
  let out = "";
  if (kind === "jeans" || kind === "pants") {
    const thread = c.a ?? (kind === "jeans" ? "#d6a457" : c.detail);
    out += dropShadow(PANTS) + fillPath(PANTS, c.p, c.o);
    out += clipped(`${id}b`, PANTS, bottomPattern(spec, c));
    out += fillPath("M28 8 L72 8 L72.25 14 L27.75 14 Z", c.t ?? c.rib, c.o, 1.2);
    for (const x of [32.5, 43.5, 55.5, 66.5]) out += fillPath(`M${x} 7 L${x + 2} 7 L${x + 2} 15.5 L${x} 15.5 Z`, c.t ?? c.rib, c.o, 0.8);
    if (kind === "jeans") {
      const dash = ` stroke-dasharray="1.6 1.3"`;
      out += strokePath("M29 15.5 Q36.5 16.5 38.5 25.5 M71 15.5 Q63.5 16.5 61.5 25.5", thread, 1.1, 0.95, dash);
      out += strokePath("M53.5 14.5 L53.5 28.5 Q53.5 33.5 50 34.5", thread, 1.1, 0.95, dash);
      out += strokePath("M62.3 15.5 L67 15.2 L67.4 20.2 L62.6 20.8 Z", thread, 0.9, 0.85, dash);
      out += strokePath("M25.3 88.5 L45.6 88.5 M54.4 88.5 L74.7 88.5", thread, 1, 0.9, dash);
      out += circle(38.3, 25.2, 0.95, "#b8873a") + circle(61.7, 25.2, 0.95, "#b8873a");
      if (c.s) out += strokePath("M28.6 16 L25.8 90 M71.4 16 L74.2 90", c.s, 1.6, 0.6);
    } else {
      out += strokePath("M29 15.5 Q36.5 16.5 38.5 25.5 M71 15.5 Q63.5 16.5 61.5 25.5", c.detail, 1.2, 0.55);
      out += strokePath("M53.5 14.5 L53.5 28.5 Q53.5 33.5 50 34.5", c.detail, 1.1, 0.5);
      out += strokePath("M36.5 19 L35.5 91 M63.5 19 L64.5 91", c.detail, 1, 0.22);
      if (c.s && spec.pattern !== "stripes" && spec.pattern !== "plaid") out += strokePath("M28.6 16 L25.8 90 M71.4 16 L74.2 90", c.s, 2, 0.9);
    }
    out += strokePath("M50 14 L50 34", c.detail, 1.1, 0.6);
    out += fillPath(PANTS, "none", c.o);
  } else if (kind === "sweatpants") {
    const cuffs = ["M27.5 82 L45.5 84 L45.2 91 L28.2 89.2 Z", "M72.5 82 L54.5 84 L54.8 91 L71.8 89.2 Z"];
    out += dropShadow(SWEATS) + cuffs.map(dropShadow).join("");
    out += fillPath(SWEATS, c.p, c.o);
    out += clipped(`${id}b`, SWEATS, bottomPattern(spec, c));
    if (c.s && spec.pattern !== "stripes" && spec.pattern !== "plaid") out += strokePath("M29.6 17 L28.2 81.5 M70.4 17 L71.8 81.5", c.s, 2.2, 0.95);
    out += cuffs.map((d) => fillPath(d, c.t ?? c.rib, c.o, 1.3)).join("");
    out += fillPath("M29 8 L71 8 L71.25 16 L28.75 16 Z", c.t ?? c.rib, c.o, 1.3);
    let gathers = "";
    for (let x = 31; x < 70; x += 3.2) gathers += `M${x.toFixed(1)} 9.5 L${x.toFixed(1)} 14.5 `;
    out += strokePath(gathers, c.detail, 0.8, 0.28);
    const string = c.a ?? (c.light ? shade(c.p, -0.45) : "#e9e6de");
    out += strokePath("M47.5 15 Q46 21 45 27 M52.5 15 Q54 21 55 27", string, 1.4, 1);
    out += strokePath("M30.5 18 L35.5 32 M69.5 18 L64.5 32", c.detail, 1.2, 0.5);
    out += fillPath(SWEATS, "none", c.o);
  } else {
    out += dropShadow(SHORTS) + fillPath(SHORTS, c.p, c.o);
    out += clipped(`${id}b`, SHORTS, bottomPattern(spec, c));
    if (c.s && spec.pattern !== "stripes" && spec.pattern !== "plaid") out += strokePath("M27.6 19 L23.2 57.6 M72.4 19 L76.8 57.6", c.s, 2.2, 0.95);
    out += fillPath("M27 12 L73 12 L73.3 18 L26.7 18 Z", c.t ?? c.rib, c.o, 1.2);
    out += strokePath("M50 18 L50 33", c.detail, 1.1, 0.6);
    out += strokePath("M27.8 19 Q34.5 20 36.5 28 M72.2 19 Q65.5 20 63.5 28", c.detail, 1.2, 0.5);
    out += strokePath("M22.9 54 L45.4 57 M77.1 54 L54.6 57", c.detail, 1, 0.4);
    out += fillPath(SHORTS, "none", c.o);
  }
  return out;
}

// ---------- footwear (side profile, toe to the right) ----------

function laces(c: Palette, pts: Array<[number, number]>): string {
  const col = c.light ? shade(c.p, -0.28) : shade(c.p, 0.45);
  return strokePath(pts.map(([x, y]) => `M${x + 1.2} ${y - 2.6} L${x - 1.2} ${y + 2.6}`).join(" "), col, 1.5, 1);
}

function drawShoe(spec: ArtSpec, c: Palette, id: string): string {
  const kind = spec.kind;
  let out = "";
  if (kind === "sneaker") {
    const upper = "M13.5 63 L13 46 Q13 39.5 19.5 39.5 Q26 40 31 43.5 Q36 46 40.5 42 L45 35.5 Q48.5 31.5 53.5 33 L60 37 Q68 42 76 45.5 Q87 49.5 91.5 53.5 Q95.5 57.5 93.5 63 Z";
    const sole = "M11 62.5 L95 62.5 Q97 69 93 72.5 L15 72.5 Q10 71.5 11 62.5 Z";
    const soleCol = c.s ?? "#f3f1ea";
    out += groundShadow(53, 74, 42);
    out += fillPath(upper, c.p, c.o);
    out += clipped(
      `${id}u`,
      upper,
      (c.a ? fillPath("M10 56.6 L98 56.6 L98 64 L10 64 Z", c.a, c.o, 1) + fillPath("M33 56.6 Q36 50 46 49.5 L58 49 Q55 52.5 55 56.6 Z", c.a, c.o, 1) : "") +
        fillPath("M12 41 Q12 52 12.6 64 L20.5 64 Q19.6 52 21.5 41.5 Q16 39.5 12 41 Z", c.a ?? shade(c.p, c.light ? -0.12 : 0.12), c.o, 1) +
        fillPath("M80 64 Q80 54.5 87.5 51 Q97 54 96 64 Z", shade(c.p, c.light ? -0.06 : 0.07), c.o, 1),
    );
    out += strokePath("M41.5 41.5 Q54 47.5 70 47.8", c.detail, 1.2, 0.55);
    out += strokePath("M15 41.8 Q24 42 31.5 45.6", c.detail, 1.3, 0.5);
    out += laces(c, [[49, 37.2], [53.6, 39.6], [58.2, 42], [62.8, 44.2]]);
    out += fillPath(upper, "none", c.o);
    out += fillPath(sole, soleCol, "currentColor");
    out += strokePath("M12.5 67.6 L94.6 67.6", outlineFor(soleCol), 1, 0.35);
  } else if (kind === "runner") {
    const upper =
      "M12.5 61 L13 49 Q14 41.5 23 41 L34 41.5 Q42 41 47.5 35.5 L54 30.5 Q58.5 28.5 62.5 32 Q75 43 88 49 Q95.5 52.5 94 61 Z";
    const sole = "M10 61 L96 61 Q98.5 67 94 72 Q60 74 18 75 Q9.5 74.5 10 61 Z";
    const soleCol = c.s ?? "#f3f1ea";
    out += groundShadow(54, 76, 43);
    out += fillPath(upper, c.p, c.o);
    let dots = "";
    const dotCol = c.light ? shade(c.p, -0.2) : shade(c.p, 0.22);
    for (let y = 36; y < 61; y += 4.2) for (let x = 52 + ((y * 10) % 4); x < 95; x += 4.4) dots += circle(x, y, 0.75, dotCol);
    out += clipped(
      `${id}u`,
      upper,
      dots +
        fillPath("M12.8 47 Q13 55 12.6 61.5 L25 61.5 Q22.5 52 27 46.5 Q19 44.5 12.8 47 Z", c.a ?? shade(c.p, c.light ? -0.14 : 0.14), c.o, 1) +
        fillPath("M80 61.5 Q80.5 53 88 49.5 Q96 53 95 61.5 Z", c.a ?? shade(c.p, c.light ? -0.14 : 0.14), c.o, 1),
    );
    out += strokePath("M45 37 Q57 45 71 46.5", c.detail, 1.2, 0.55);
    out += laces(c, [[50.5, 37.4], [55, 39.6], [59.5, 41.8], [64, 43.6]]);
    out += fillPath(upper, "none", c.o);
    out += fillPath(sole, soleCol, "currentColor");
    out += strokePath("M13 72.2 Q55 71.6 94.5 69.4", shade(soleCol, -0.3), 2, 0.9);
    out += strokePath("M20 66 Q35 63.5 50 66 Q65 68.5 80 65.5", outlineFor(soleCol), 1, 0.35);
  } else if (kind === "boot") {
    const upper =
      "M15 62 L15 37 Q15 31.5 21 31.5 L38 32 Q43 32 45 28.5 L53 26.5 Q59 26 61.5 32 L65 41 Q78 45 88 50.5 Q94.5 54 93.5 62 Z";
    const lug =
      "M13 64.5 L95 64.5 L95 70 L91.5 70 L90 73.5 L86.5 70 L83 73.5 L79.5 70 L76 73.5 L72.5 70 L69 73.5 L65.5 70 L62 73.5 L58.5 70 L55 73.5 L51.5 70 L48 73.5 L44.5 70 L41 73.5 L37.5 70 L34 73.5 L30.5 70 L27 73.5 L23.5 70 L20 73.5 L16.5 70 L13 70 Z";
    const soleCol = c.s ?? "#2b2623";
    out += groundShadow(54, 75, 42);
    out += fillPath(upper, c.p, c.o);
    out += fillPath(
      "M15 38.5 L15 36 Q15 31.5 21 31.5 L38.5 32 Q43 32 45 28.5 L46.8 31.5 Q44 36 38 36 L21 36 Q18 36 17.4 38.5 Z",
      c.t ?? shade(c.p, c.light ? -0.18 : 0.14),
      c.o,
      1.1,
    );
    out += strokePath("M74 62 Q75 51.5 85 50.2", c.detail, 1.2, 0.55);
    out += strokePath("M23 36.5 L23 61.5", c.detail, 1.1, 0.4);
    out += strokePath("M45 31 Q55 40 66 42", c.detail, 1.2, 0.5);
    out += laces(c, [[48.5, 32.8], [53, 35.4], [57.5, 38], [62, 40.4]]);
    for (const [x, y] of [[46.4, 30.6], [51, 33.2], [55.6, 35.8], [60.2, 38.2]] as const) out += circle(x, y, 1, "#c1c4c9", c.o, 0.5);
    out += fillPath(upper, "none", c.o);
    out += fillPath("M14 62 L94.5 62 L94.5 64.8 L14 64.8 Z", shade(soleCol, 0.12), "currentColor", 1);
    out += strokePath("M16 63.4 L92.5 63.4", "#cdb68a", 0.9, 0.9, ` stroke-dasharray="1.5 1.2"`);
    out += fillPath(lug, soleCol, "currentColor", 1.4);
  } else {
    // dress shoe
    const upper = "M11 61 L11.5 49 Q12 44 19 44 L35 44.5 Q43 45 49 41.5 L56 40.5 Q74 42 88 50 Q96.5 54.5 95 61 Z";
    const sole = "M10 61 L96 61 Q96.5 64.8 92.5 65 L33 65 L33 68.5 L13 68.5 L12.5 65 Q10 64.5 10 61 Z";
    const soleCol = c.s ?? (c.light ? "#4a3427" : "#3a2a20");
    out += groundShadow(53, 70, 42);
    out += fillPath(upper, c.p, c.o);
    out += strokePath("M78 61 Q78 51.5 86 49.6", c.detail, 1.2, 0.55);
    out += strokePath("M47 42.5 Q55 49.5 67 48.6", c.detail, 1.1, 0.5);
    out += strokePath("M13 47 Q24 47.6 36 47.4", c.detail, 1, 0.35);
    out += strokePath("M52.6 42.4 L56 45.4 M56 41.6 L59.4 44.4 M59.4 41.4 L62.6 43.8", c.light ? shade(c.p, -0.35) : shade(c.p, 0.4), 1.3, 1);
    out += strokePath("M81 52.6 Q87.5 52.4 91.5 55.6", "#ffffff", 1.6, 0.32);
    out += fillPath(upper, "none", c.o);
    out += fillPath(sole, soleCol, outlineFor(soleCol), 1.4);
  }
  return out;
}

// ---------- socks, belt, other ----------

function drawSocks(c: Palette, id: string): string {
  const sock = "M37 6 L63 6 L63 53 Q63 61 70.5 64 L86.5 70.5 Q95.5 74.5 92.5 83.5 Q89 91.5 79 89 L44 80.5 Q34.5 78 36.8 66 Z";
  const band = c.s ?? c.t ?? c.rib;
  const patch = shade(c.p, c.light ? -0.1 : 0.1);
  const one = (dx: number, dy: number, fill: string, cid: string) => {
    const t = `transform="translate(${dx} ${dy})"`;
    let ribs = "";
    for (let x = 40; x < 62; x += 3.3) ribs += `M${x.toFixed(1)} 7.5 L${x.toFixed(1)} 15.5 `;
    return (
      `<g ${t}>` +
      fillPath(sock, fill, c.o) +
      clipped(
        cid,
        sock,
        fillPath("M30 62 Q33 80 46 82 L48.5 72 Q41.5 70.5 41.5 62 Z", patch, c.o, 0.9) +
          fillPath("M88 68 Q99 74 94 86 Q90 94 78 92 L82 79 Z", patch, c.o, 0.9) +
          fillPath("M30 4 L70 4 L70 17 L30 17 Z", band, c.o, 1),
      ) +
      strokePath(ribs, c.detail, 0.8, 0.3) +
      fillPath(sock, "none", c.o) +
      `</g>`
    );
  };
  return groundShadow(62, 92, 30) + one(-9, -2, shade(c.p, c.light ? -0.07 : 0.07), `${id}k`) + one(2, 3, c.p, `${id}m`);
}

function drawBelt(c: Palette): string {
  const strap = "M27 43 L88 43 Q95 43 95 50 Q95 57 88 57 L27 57 Z";
  const metal = "#c3c6cb";
  let out = dropShadow(strap) + fillPath(strap, c.p, c.o);
  if (c.s) out += fillPath("M27 53.8 L88 53.8 Q93.4 53.8 94.6 51.4 Q95 57 88 57 L27 57 Z", c.s, c.o, 1);
  out += strokePath("M29 45.6 L87.5 45.6 Q92.4 45.6 92.6 50", c.detail, 0.9, 0.45, ` stroke-dasharray="1.4 1.2"`);
  for (const x of [70, 76, 82]) out += circle(x, 50, 1.25, shade(c.p, c.light ? -0.55 : -0.6));
  out += `<rect x="8" y="38" width="19" height="24" rx="4.5" fill="none" stroke="#7d8187" stroke-width="5.4"/>`;
  out += `<rect x="8" y="38" width="19" height="24" rx="4.5" fill="none" stroke="${metal}" stroke-width="3.4"/>`;
  out += strokePath("M12 50 L31 50", "#7d8187", 3.2, 1) + strokePath("M12 50 L31 50", metal, 1.8, 1);
  out += fillPath("M30 41 L35 41 L35 59 L30 59 Z", shade(c.p, c.light ? -0.12 : 0.12), c.o, 1);
  return out;
}

function drawAccessory(c: Palette): string {
  const tag = "M28 30 L64 30 L82 50 L64 70 L28 70 Q24 70 24 66 L24 34 Q24 30 28 30 Z";
  return (
    dropShadow(tag) +
    fillPath(tag, c.p, c.o) +
    circle(34, 50, 3.4, c.inside, c.o, 1.2) +
    strokePath("M34 46.6 Q30 30 44 18", c.detail, 1.4, 0.7) +
    strokePath("M44 44 L68 44 M44 50 L72 50 M44 56 L66 56", c.detail, 1.6, 0.35)
  );
}

function drawUnknown(c: Palette): string {
  const hanger = "M50 30 L13 58 Q10 61 14.5 61 L85.5 61 Q90 61 87 58 Z";
  return (
    strokePath("M50 30 L50 24 Q50 17 56 17 Q62 17 62 22.5 Q62 27 57 28", c.o, 2.6, 1) +
    dropShadow(hanger) +
    fillPath(hanger, c.p, c.o) +
    fillPath("M50 36 L22 57 L78 57 Z", c.inside, c.o, 1)
  );
}

const SHOES: ReadonlySet<ArtKind> = new Set(["sneaker", "runner", "boot", "dressshoe"]);
const BOTTOMS: ReadonlySet<ArtKind> = new Set(["jeans", "pants", "sweatpants", "shorts"]);
const TOPS: ReadonlySet<ArtKind> = new Set([
  "tshirt",
  "longsleeve",
  "jersey",
  "polo",
  "buttondown",
  "crewneck",
  "quarterzip",
  "fullzip",
  "hoodie",
  "jacket",
  "blazer",
]);

export function renderGarmentSvg(spec: ArtSpec, opts: { size?: number; title?: string } = {}): string {
  const rawSize = Number(opts.size ?? 96);
  const size = Number.isFinite(rawSize) ? Math.max(8, Math.min(1024, Math.round(rawSize))) : 96;
  const id = `ga${(++seq).toString(36)}`;
  const c = resolve(spec);
  const kind = spec.kind;

  let body: string;
  if (TOPS.has(kind)) body = drawTop(spec, c, id);
  else if (BOTTOMS.has(kind)) body = drawBottom(spec, c, id);
  else if (SHOES.has(kind)) body = drawShoe(spec, c, id);
  else if (kind === "socks") body = drawSocks(c, id);
  else if (kind === "belt") body = drawBelt(c);
  else if (kind === "accessory") body = drawAccessory(c);
  else body = drawUnknown(c);

  const title = opts.title?.trim();
  const a11y = title
    ? `role="img" aria-label="${escapeXml(title)}"><title>${escapeXml(title)}</title>`
    : `aria-hidden="true" focusable="false">`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" ${a11y}${body}</svg>`;
}
