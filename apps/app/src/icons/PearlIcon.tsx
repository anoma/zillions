import type { ComponentProps } from "react";

// Pearl (PRL) logo, from Pearl Research Labs
// (https://github.com/pearl-research-labs/pearl, ISC),
// apps/apps/pearl-desktop-wallet/resources/pearl-logo.svg, centred on a circular background.
export function PearlIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="pearl-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#pearl-clip)">
        <circle cx="12" cy="12" r="12" fill="#FFFFFF" />
        <g transform="translate(4.08 5.47) scale(0.0421277)">
          <path
            fill="#000"
            d="M172.982 29.997h67.222C304 30 347 59 347 108.5c0 45.5-40 78.5-107 78.5v-17c44-2 60-28 60-62 0-38-26-61-66-61h-16v216h47v17H131v-17h41.982zM135 186.934c-65.35 0-106-29.423-106-78.685 0-45.278 38.744-78.252 106-78.252z"
          />
        </g>
      </g>
    </svg>
  );
}
