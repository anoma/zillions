import type { ComponentProps } from "react";

// KAITO (KAITO) logo, from SmolDapp tokenAssets
// (https://github.com/SmolDapp/tokenAssets, MIT),
// tokens/8453/0x98d0baa52b2d063e780de12f615f963fe8537553/logo.svg, fitted into a circle.
export function KaitoIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="kaito-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
        <linearGradient id="kaito-a">
          <stop offset="0" stopColor="#003d36" />
          <stop offset=".5" stopOpacity=".949" />
          <stop offset="1" stopColor="#003d33" />
        </linearGradient>
        <linearGradient
          href="#kaito-a"
          id="kaito-b"
          x1="-.071"
          x2="26.425"
          y1="-4.361"
          y2="22.265"
          gradientUnits="userSpaceOnUse"
          spreadMethod="reflect"
        />
      </defs>
      <g clipPath="url(#kaito-clip)">
        <g transform="scale(0.899989)">
          <path
            fill="url(#kaito-b)"
            d="M-.2-4.417h26.667V22.25H-.2z"
            transform="translate(.2 4.417)"
          />
          <path
            fill="#32ffdc"
            d="M21.333 6.297a.964.964 0 0 0-.964-.964h-2.072a.964.964 0 0 0-.964.964v1.721a.96.96 0 0 1-.282.682l-1.315 1.315a.96.96 0 0 1-.681.282H12.32a.964.964 0 0 1-.964-.964V6.297a.964.964 0 0 0-.963-.964H6.297a.964.964 0 0 0-.964.964v4.097c0 .532.432.963.964.963h3.036c.533 0 .964.432.964.964v2.024a.964.964 0 0 1-.964.964H6.297a.964.964 0 0 0-.964.964v4.096c0 .533.432.964.964.964h4.097a.964.964 0 0 0 .963-.964v-3.084c0-.532.432-.964.964-.964h2.662c.255 0 .5.102.681.283l1.387 1.386c.18.181.282.426.282.682v1.697c0 .533.432.964.964.964h2.072a.964.964 0 0 0 .964-.964v-2.072a.964.964 0 0 0-.964-.964h-1.667a.96.96 0 0 1-.682-.282l-1.416-1.417a.96.96 0 0 1-.283-.681v-3.216c0-.255.102-.5.283-.681l1.44-1.44a.96.96 0 0 1 .681-.283h1.644a.964.964 0 0 0 .964-.964z"
          />
        </g>
      </g>
    </svg>
  );
}
