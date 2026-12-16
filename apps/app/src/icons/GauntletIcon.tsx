import type { ComponentProps } from "react";

// Gauntlet (gtUSDCp vault) logo, from DefiLlama icons
// (https://github.com/DefiLlama/icons),
// assets/protocols/gauntlet.jpg, scaled to 128px and clipped to a circle.
// No vector original is available, so the bitmap is embedded in the SVG.
const GAUNTLET_LOGO =
  "data:image/jpeg;base64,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";

export function GauntletIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="gauntlet-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <image
        href={GAUNTLET_LOGO}
        width="24"
        height="24"
        clipPath="url(#gauntlet-clip)"
      />
    </svg>
  );
}
