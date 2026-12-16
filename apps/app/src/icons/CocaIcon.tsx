import type { ComponentProps } from "react";

// COCA (COCA) logo, from SmolDapp tokenAssets
// (https://github.com/SmolDapp/tokenAssets, MIT),
// tokens/8453/0x959fc04dbf97a27073f89237cd62605f4d1b906d/logo.svg, fitted into a circle.
export function CocaIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="coca-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
        <radialGradient
          id="coca-a"
          cx="0"
          cy="0"
          r="1"
          gradientTransform="rotate(90 21.118 265.747)scale(337.891)"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#292929" />
          <stop offset=".5" />
          <stop offset="1" />
        </radialGradient>
        <radialGradient
          id="coca-b"
          cx="0"
          cy="0"
          r="1"
          gradientTransform="rotate(45 -388.264 86.246)scale(1238.82)"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#3267F2" />
          <stop offset="1" stopOpacity="0" />
        </radialGradient>
        <radialGradient
          id="coca-c"
          cx="0"
          cy="0"
          r="1"
          gradientTransform="rotate(45 250 603.553)scale(521.353)"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#3267F2" />
          <stop offset="1" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g clipPath="url(#coca-clip)">
        <g transform="scale(0.048)">
          <path fill="url(#coca-a)" d="M0 0h500v500H0z" />
          <path fill="url(#coca-b)" d="M0 0h500v500H0z" />
          <path fill="url(#coca-c)" d="M0 0h500v500H0z" />
          <path
            fill="#fff"
            d="m287.69 250.823 91.753-89.775-41.312-40.398-133.063 130.173 131.567 128.66 41.311-40.399z"
          />
          <path
            fill="#fff"
            d="M46.875 250.774 179.939 120.65l41.311 40.398-91.753 89.726 90.256 88.31-41.311 40.399zm360.487 44.692c25.543 0 46.25-20.25 46.25-45.229s-20.707-45.228-46.25-45.228c-25.544 0-46.251 20.249-46.251 45.228s20.707 45.229 46.251 45.229"
          />
        </g>
      </g>
    </svg>
  );
}
