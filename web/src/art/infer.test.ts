import { describe, expect, it } from "vitest";
import { inferArt, inferKind } from "./infer";
import { colorFromWords, luminance, parseColorMentions, parseColors, safeHex, shade } from "./palette";
import { escapeXml, renderGarmentSvg } from "./render";
import { ART_KINDS, ART_KIND_LABELS, isArtKind } from "./types";

// Invented, generic descriptions only — never real inventory text.
const k = (description: string, category = "", slot?: string) => inferKind({ description, category, slot });

describe("inferKind", () => {
  it.each([
    ["Forest green half-zip pullover", "Layers", "quarterzip"],
    ["Charcoal full-zip track top", "Layers", "fullzip"],
    ["Heather gray hooded sweatshirt", "", "hoodie"],
    ["Mustard hoodie with kangaroo pocket", "", "hoodie"],
    ["Rust corduroy sport coat", "", "blazer"],
    ["Olive waxed field jacket", "", "jacket"],
    ["Washed black denim", "Bottoms", "jeans"],
    ["Indigo slim jeans", "", "jeans"],
    ["Denim jacket with sherpa collar", "", "jacket"],
    ["Camel wool trousers", "", "pants"],
    ["Navy joggers with cuffs", "", "sweatpants"],
    ["Striped pajama pants", "", "sweatpants"],
    ["Sand chino-style shorts", "", "shorts"],
    ["Teal swim trunks", "", "shorts"],
    ["Orange hockey jersey #19", "", "jersey"],
    ["Lilac piqué polo", "", "polo"],
    ["Burgundy-and-cream rugby shirt", "", "polo"],
    ["Pale pink oxford button-down", "", "buttondown"],
    ["Tan flannel", "", "buttondown"],
    ["Ecru cable-knit sweater", "", "crewneck"],
    ["Slate long-sleeve henley", "", "longsleeve"],
    ["Lime graphic tee", "", "tshirt"],
    ["Black muscle tank", "", "tshirt"],
    ["Brown suede chukka boots", "", "boot"],
    ["Cognac penny loafers", "", "dressshoe"],
    ["Teal mesh running shoes", "", "runner"],
    ["Cream canvas low-top sneakers", "", "sneaker"],
    ["Tan leather belt with brass buckle", "", "belt"],
    ["Gray wool socks", "", "socks"],
  ])("%s → %s", (description, category, expected) => {
    expect(k(description, category)).toBe(expected);
  });

  it("treats a plain 'shirt' as a button-down only in a shirts category", () => {
    expect(k("Lavender shirt", "Shirts and button-downs")).toBe("buttondown");
    expect(k("Lavender shirt", "Tops and jerseys")).toBe("tshirt");
  });

  it("falls back to category, then slot, then unknown", () => {
    expect(k("Mystery item", "Footwear")).toBe("sneaker");
    expect(k("Mystery item", "Shorts (legacy XX ID)")).toBe("shorts");
    expect(k("Mystery item", "Suits and tailoring", "bottom")).toBe("pants");
    expect(k("Mystery item", "Suits and tailoring")).toBe("blazer");
    expect(k("Mystery item", "", "layer")).toBe("jacket");
    expect(k("Mystery item", "", "socks")).toBe("socks");
    expect(k("Mystery item", "")).toBe("unknown");
  });

  it("honours a valid artType override and ignores an invalid one", () => {
    expect(inferKind({ description: "Black jeans", category: "", artType: "pants" })).toBe("pants");
    expect(inferKind({ description: "Black jeans", category: "", artType: "spaceship" })).toBe("jeans");
  });
});

describe("colours", () => {
  it("parses simple and compound colour words in order", () => {
    expect(parseColors("Forest green half-zip")).toEqual([colorFromWords("forest-green")]);
    const [a, b] = parseColors("Cream/rust striped scarf");
    expect(a).toBe(colorFromWords("cream"));
    expect(b).toBe(colorFromWords("rust"));
  });

  it("applies modifiers like dark, light and very pale", () => {
    const teal = colorFromWords("teal")!;
    expect(luminance(colorFromWords("dark-teal")!)).toBeLessThan(luminance(teal));
    expect(luminance(colorFromWords("very pale teal")!)).toBeGreaterThan(luminance(colorFromWords("pale teal")!));
    expect(parseColors("Dark lilac tee")[0]).toBe(shade(colorFromWords("lilac")!, -0.38));
  });

  it("treats a bare 'dark' as a dark colour", () => {
    expect(parseColors("Dark band tee")).toHaveLength(1);
    expect(luminance(parseColors("Dark band tee")[0]!)).toBeLessThan(0.05);
  });

  it("assigns roles from following nouns", () => {
    const roles = parseColorMentions("Cream canvas sneakers with red heel tab and gum sole").map((m) => m.role);
    expect(roles).toEqual(["main", "detail", "sole"]);
    const trim = parseColorMentions("Lilac polo with white collar");
    expect(trim.map((m) => m.role)).toEqual(["main", "trim"]);
  });

  it("maps sole, accent and trim into the spec", () => {
    const shoe = inferArt({ description: "Cream canvas sneakers with red heel tab and gum sole", category: "" });
    expect(shoe.kind).toBe("sneaker");
    expect(shoe.primary).toBe(colorFromWords("cream"));
    expect(shoe.secondary).toBe(colorFromWords("gum"));
    expect(shoe.accent).toBe(colorFromWords("red"));
    const polo = inferArt({ description: "Lilac polo with white collar", category: "" });
    expect(polo.trim).toBe(colorFromWords("white"));
  });

  it("gives jeans denim blue by default and for plain 'blue'", () => {
    const plain = inferArt({ description: "Relaxed jeans", category: "" });
    const blue = inferArt({ description: "Relaxed blue jeans", category: "" });
    expect(plain.primary).toBe(blue.primary);
    expect(inferArt({ description: "Light-wash denim pants (test)", category: "" }).primary).toBe(colorFromWords("light-wash"));
  });

  it("falls back to neutral gray for unknown colours and never throws", () => {
    const spec = inferArt({ description: "Zorblax-coloured tee", category: "" });
    expect(spec.kind).toBe("tshirt");
    expect(spec.primary).toMatch(/^#[0-9a-f]{6}$/);
    expect(() => inferArt({ description: "", category: "" })).not.toThrow();
  });

  it("blends near-identical colour pairs but keeps distinct two-tones", () => {
    expect(inferArt({ description: "Sand/khaki shorts", category: "" }).secondary).toBeUndefined();
    expect(inferArt({ description: "White/maroon baseball tee", category: "" }).secondary).toBe(colorFromWords("maroon"));
  });

  it("honours artColor overrides as hex or words", () => {
    expect(inferArt({ description: "Black tee", category: "", artColor: "#123abc" }).primary).toBe("#123abc");
    expect(inferArt({ description: "Black tee", category: "", artColor: "forest green" }).primary).toBe(colorFromWords("forest-green"));
    expect(inferArt({ description: "Black tee", category: "", artColor: "not a colour" }).primary).toBe(colorFromWords("black"));
  });
});

describe("patterns, sleeves and numbers", () => {
  it("detects plaid, stripes, graphics and jersey numbers", () => {
    expect(inferArt({ description: "Red/black plaid overshirt", category: "" }).pattern).toBe("plaid");
    expect(inferArt({ description: "Sky-striped camp-collar shirt", category: "" }).pattern).toBe("stripes");
    expect(inferArt({ description: "Lime graphic tee", category: "" }).pattern).toBe("graphic");
    const jersey = inferArt({ description: "Orange hockey jersey #19", category: "" });
    expect(jersey).toMatchObject({ kind: "jersey", pattern: "number", number: "19" });
  });

  it("ignores stripes that only describe a waistband or collar", () => {
    expect(inferArt({ description: "Navy gym shorts with striped waistband", category: "" }).pattern).toBe("none");
  });

  it("ignores graphics that are only on the back", () => {
    expect(inferArt({ description: "Black hoodie with large back graphic", category: "" }).pattern).toBe("none");
  });

  it("infers sleeve length", () => {
    expect(inferArt({ description: "Black muscle tank", category: "" }).sleeve).toBe("none");
    expect(inferArt({ description: "Teal basketball jersey #3", category: "" }).sleeve).toBe("none");
    expect(inferArt({ description: "Short-sleeve olive camp button-up (test)", category: "" }).sleeve).toBe("short");
    expect(inferArt({ description: "Lilac long-sleeve polo", category: "" }).sleeve).toBe("long");
    expect(inferArt({ description: "Navy jeans", category: "" }).sleeve).toBeUndefined();
  });
});

describe("renderGarmentSvg", () => {
  it("renders every kind as an SVG with a viewBox", () => {
    for (const kind of ART_KINDS) {
      const svg = renderGarmentSvg({ kind, primary: "#336699", secondary: "#ffcc00", accent: "#ff0000", pattern: "stripes" });
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain('viewBox="0 0 100 100"');
      expect(svg.endsWith("</svg>")).toBe(true);
    }
  });

  it("escapes the title", () => {
    const svg = renderGarmentSvg({ kind: "tshirt", primary: "#ffffff" }, { title: `<script>alert("x")</script> & 'y'` });
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("&amp;");
    expect(svg).toContain("&quot;");
    expect(svg).toContain('role="img"');
  });

  it("is hidden from assistive tech without a title", () => {
    expect(renderGarmentSvg({ kind: "tshirt", primary: "#ffffff" })).toContain('aria-hidden="true"');
  });

  it("rejects non-hex colours and unsafe numbers", () => {
    const svg = renderGarmentSvg({
      kind: "jersey",
      primary: 'red" onload="alert(1)',
      secondary: "url(javascript:alert(1))",
      accent: "expression(x)",
      trim: "#zzzzzz",
      pattern: "number",
      number: "<b>9</b>",
    });
    expect(svg).not.toMatch(/onload|javascript|expression|#zzzzzz|<b>/);
    for (const [, hex] of svg.matchAll(/(?:fill|stroke)="(#[^"]*)"/g)) expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("uses unique clip-path ids so many SVGs can share a page", () => {
    const spec = { kind: "tshirt" as const, primary: "#336699", pattern: "plaid" as const };
    const id = (s: string) => s.match(/clipPath id="([^"]+)"/)?.[1];
    expect(id(renderGarmentSvg(spec))).not.toBe(id(renderGarmentSvg(spec)));
  });

  it("clamps size", () => {
    expect(renderGarmentSvg({ kind: "belt", primary: "#000000" }, { size: 99999 })).toContain('width="1024"');
    expect(renderGarmentSvg({ kind: "belt", primary: "#000000" }, { size: Number.NaN })).toContain('width="96"');
  });

  it("escapeXml handles all special characters", () => {
    expect(escapeXml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});

describe("types and helpers", () => {
  it("labels every kind", () => {
    for (const kind of ART_KINDS) expect(ART_KIND_LABELS[kind]).toBeTruthy();
    expect(isArtKind("hoodie")).toBe(true);
    expect(isArtKind("cape")).toBe(false);
  });

  it("safeHex normalises short hex and falls back otherwise", () => {
    expect(safeHex("#ABC")).toBe("#aabbcc");
    expect(safeHex("#A1B2C3")).toBe("#a1b2c3");
    expect(safeHex("blue", "#010203")).toBe("#010203");
  });
});
