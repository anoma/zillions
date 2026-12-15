import type { ComponentProps } from "react";

// Moonwell (mwUSDC vault) logo, from DefiLlama icons
// (https://github.com/DefiLlama/icons),
// assets/protocols/moonwell.jpg, scaled to 128px and clipped to a circle.
// No vector original is available, so the bitmap is embedded in the SVG.
const MOONWELL_LOGO =
  "data:image/jpeg;base64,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";

export function MoonwellIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="moonwell-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <image
        href={MOONWELL_LOGO}
        width="24"
        height="24"
        clipPath="url(#moonwell-clip)"
      />
    </svg>
  );
}
