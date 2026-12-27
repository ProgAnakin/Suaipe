import { memo } from "react";
import logoSrc from "@/assets/suaipe-logo.png";

interface SuaipeLogoProps {
  /** Rendered size in px (square — height === width). */
  size?: number;
}

// Official Suaipe brand mark — glossy 3D "S" in electric-blue, on a
// transparent background, supplied by the brand owner as a 512×512 PNG
// (src/assets/suaipe-logo.png, already cropped to its visible bbox).
// The asset carries its own highlights and depth, so we just render the
// image; no SVG glow is applied to avoid muddying the gloss.
export const SuaipeLogo = memo(({ size = 80 }: SuaipeLogoProps) => (
  <div
    className="inline-flex items-center"
    style={{ height: size }}
  >
    <img
      src={logoSrc}
      alt="Suaipe"
      width={size}
      height={size}
      draggable={false}
      style={{
        width: size,
        height: size,
        objectFit: "contain",
        // Subtle ambient halo behind the gloss so the mark reads on either
        // the kiosk's deep-navy panels or slightly lighter surfaces.
        filter: "drop-shadow(0 0 24px hsla(217, 91%, 60%, 0.35))",
        userSelect: "none",
        // Prevents iOS Safari from showing the long-press image menu.
        WebkitTouchCallout: "none",
      }}
    />
  </div>
));

SuaipeLogo.displayName = "SuaipeLogo";
