import type { ComponentProps } from "react";

// Infinex (INX) logo, from DefiLlama icons
// (https://github.com/DefiLlama/icons),
// assets/protocols/infinex.jpg, scaled to 128px on its own background colour and clipped to a circle.
// No vector original is available, so the bitmap is embedded in the SVG.
const INFINEX_LOGO =
  "data:image/jpeg;base64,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";

export function InfinexIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="infinex-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <image
        href={INFINEX_LOGO}
        width="24"
        height="24"
        clipPath="url(#infinex-clip)"
      />
    </svg>
  );
}
