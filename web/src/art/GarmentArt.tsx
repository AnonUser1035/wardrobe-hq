import { useMemo } from "react";
import type { ArtSpec } from "./types";
import { renderGarmentSvg } from "./render";

export interface GarmentArtProps {
  spec: ArtSpec;
  /** Rendered width and height in CSS pixels. */
  size?: number;
  /** Accessible name, e.g. "Illustration of navy crewneck". */
  title: string;
  className?: string;
}

/**
 * A generic illustration of a garment (never a photo). The SVG markup comes
 * from renderGarmentSvg, which validates every colour and escapes the title,
 * so injecting it is safe.
 */
export function GarmentArt({ spec, size = 96, title, className }: GarmentArtProps) {
  const key = JSON.stringify(spec);
  const html = useMemo(() => renderGarmentSvg(spec, { size, title }), [key, size, title]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span
      className={className}
      style={{ display: "inline-block", width: size, height: size, lineHeight: 0, flex: "none" }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
