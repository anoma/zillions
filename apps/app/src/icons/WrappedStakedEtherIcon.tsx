import type { ComponentProps } from "react";

// Wrapped stETH (wstETH) logo, from SmolDapp tokenAssets
// (https://github.com/SmolDapp/tokenAssets, MIT),
// tokens/1/0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0/logo.svg, fitted into a circle.
export function WrappedStakedEtherIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="wrapped-staked-ether-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#wrapped-staked-ether-clip)">
        <g transform="scale(0.75)">
          <path
            fill="#47A1F9"
            fillRule="evenodd"
            d="M32 16c0-8.828-7.172-16-16-16S0 7.172 0 16s7.172 16 16 16 16-7.172 16-16"
            clipRule="evenodd"
          />
          <path
            fill="#fff"
            d="m9.004 14.791-.191.293C6.66 18.386 7.14 22.709 9.968 25.48a8.6 8.6 0 0 0 6.024 2.445z"
          />
          <path
            fill="#A6D8FB"
            d="m16 9.867-6.024 3.444L16 16.751z"
            opacity=".6"
          />
          <path fill="#fff" d="m16 4.075-6.024 9.237L16 9.858z" />
          <path
            fill="#A6D8FB"
            d="m16 18.782-6.996-3.991L16 27.925zm6.997-3.991.19.293c2.152 3.302 1.672 7.625-1.155 10.396a8.6 8.6 0 0 1-6.024 2.445z"
            opacity=".6"
          />
          <path
            fill="#5DB3F8"
            d="m16 9.867 6.024 3.444L16 16.751z"
            opacity=".2"
          />
          <path
            fill="#A6D8FB"
            d="m16 4.075 6.024 9.237L16 9.858z"
            opacity=".6"
          />
          <path
            fill="#5DB3F8"
            d="m16 18.782 6.996-3.991L16 27.925z"
            opacity=".2"
          />
        </g>
      </g>
    </svg>
  );
}
