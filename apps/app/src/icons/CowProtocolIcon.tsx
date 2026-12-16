import type { ComponentProps } from "react";

// CoW Protocol (COW) logo, from SmolDapp tokenAssets
// (https://github.com/SmolDapp/tokenAssets, MIT),
// tokens/100/0x177127622c4a00f3d409b75571e12cb3c8973d3c/logo.svg, fitted into a circle.
export function CowProtocolIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="cow-protocol-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#cow-protocol-clip)">
        <g transform="scale(0.06)">
          <rect width="400" height="400" fill="#f2cd16" rx="200" />
          <path
            fill="#544003"
            fillRule="evenodd"
            d="M166.373 304a30.67 30.67 0 0 1-29.237-21.395l-20.778-65.494h-12.775a30.67 30.67 0 0 1-29.237-21.395L62 156.8h46.309L83.884 120h231.432l-24.425 36.8H337.2l-12.346 38.916a30.67 30.67 0 0 1-29.237 21.395h-12.775l-20.778 65.494A30.67 30.67 0 0 1 232.827 304zm-15.697-104.778c0 9.88 7.377 17.889 16.478 17.889s16.478-8.009 16.478-17.889-7.377-17.889-16.478-17.889-16.478 8.009-16.478 17.889m97.849 0c0 9.88-7.378 17.889-16.479 17.889s-16.478-8.009-16.478-17.889 7.377-17.889 16.478-17.889 16.479 8.009 16.479 17.889"
            clipRule="evenodd"
          />
        </g>
      </g>
    </svg>
  );
}
