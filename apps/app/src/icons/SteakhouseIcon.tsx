import type { ComponentProps } from "react";

// Steakhouse Financial (steakUSDC vault) logo, from DefiLlama icons
// (https://github.com/DefiLlama/icons),
// assets/protocols/steakhouse-financial.jpg, scaled to 128px and clipped to a circle.
// No vector original is available, so the bitmap is embedded in the SVG.
const STEAKHOUSE_LOGO =
  "data:image/jpeg;base64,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";

export function SteakhouseIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="steakhouse-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <image
        href={STEAKHOUSE_LOGO}
        width="24"
        height="24"
        clipPath="url(#steakhouse-clip)"
      />
    </svg>
  );
}
