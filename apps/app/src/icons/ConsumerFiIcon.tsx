import type { ComponentProps } from "react";

// ConsumerFi Protocol (CFI) logo, from SmolDapp tokenAssets
// (https://github.com/SmolDapp/tokenAssets, MIT),
// tokens/8453/0x0382e3fee4a420bd446367d468a6f00225853420/logo-128.png, scaled to 128px and clipped to a circle.
// No vector original is available, so the bitmap is embedded in the SVG.
const CONSUMER_FI_LOGO =
  "data:image/jpeg;base64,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";

export function ConsumerFiIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="consumer-fi-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <image
        href={CONSUMER_FI_LOGO}
        width="24"
        height="24"
        clipPath="url(#consumer-fi-clip)"
      />
    </svg>
  );
}
