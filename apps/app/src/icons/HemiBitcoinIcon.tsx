import type { ComponentProps } from "react";

// Hemi Bitcoin (hemiBTC) logo, from SmolDapp tokenAssets
// (https://github.com/SmolDapp/tokenAssets, MIT),
// tokens/1/0x06ea695b91700071b161a434fed42d1dcbad9f00/logo.svg, fitted into a circle.
export function HemiBitcoinIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="hemi-bitcoin-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
        <radialGradient
          id="hemi-bitcoin-a"
          cx="0"
          cy="0"
          r="1"
          gradientTransform="rotate(54.168 -42.31 263.393)scale(497.082)"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FF8A44" />
          <stop offset="1" stopColor="#CC5611" />
        </radialGradient>
      </defs>
      <g clipPath="url(#hemi-bitcoin-clip)">
        <g transform="scale(0.04)">
          <path
            fill="url(#hemi-bitcoin-a)"
            d="M300 600c165.685 0 300-134.315 300-300S465.685 0 300 0 0 134.315 0 300s134.315 300 300 300"
          />
          <path
            fill="#FFF6ED"
            d="M438.025 265.461c6.167-38.1-20.798-55.734-35.932-65.466-15.068-9.734-38.1-16.734-38.1-16.734l14.733-59.333-34-8.534-14.733 59.333-27.167-6.867 14.733-59.332-34.4-8.567-14.733 59.333-71.9-18.066-8.734 35.199s35.501 8.868 39.401 9.9c3.999.968 3.466 3 3.133 4.334s-44.667 180.166-45.334 182.533c-.532 2.4-.933 3.766-4.233 3l-37.7-9.466-9.7 39.1 69.6 17.433-14.1 56.733 37.101 9.3 14.1-56.766 23.1 5.799-14.1 56.767 35.332 8.867 14.133-56.733 26.602 6.666c17.665 4.434 84.799 5.267 99.398-53.7 14.635-59-33.733-83.967-33.733-83.967s41.001-12.666 47.233-50.766m-80.566 109.4c-6.999 28.234-38.499 30.4-45.666 28.567l-63.166-15.801 18.666-75.399 65.5 16.4c12.567 3.199 31.7 18 24.666 46.233m11.667-114.833c-7.467 30.066-37.467 28.7-46.933 26.367l-46.168-11.568 17.801-71.766 42.134 10.533c7.2 1.8 40.666 16.401 33.166 46.434"
          />
        </g>
      </g>
    </svg>
  );
}
