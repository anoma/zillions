import type { ComponentProps } from "react";

// THORWallet (TITN) logo, from SmolDapp tokenAssets
// (https://github.com/SmolDapp/tokenAssets, MIT),
// tokens/8453/0xe62bfbe57763ec24c0f130426f34dbce11fc5b06/logo.svg, fitted into a circle.
export function ThorWalletIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="thor-wallet-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
        <linearGradient
          id="thor-wallet-a"
          x1="151.667"
          x2="62.387"
          y1="23.091"
          y2="146.479"
          gradientUnits="userSpaceOnUse"
        >
          <stop />
          <stop offset=".512" stopColor="#fff" />
          <stop offset="1" />
        </linearGradient>
        <linearGradient
          id="thor-wallet-b"
          x1="107.23"
          x2="84.862"
          y1="68.415"
          y2="99.336"
          gradientUnits="userSpaceOnUse"
        >
          <stop />
          <stop offset=".512" stopColor="#fff" />
          <stop offset="1" />
        </linearGradient>
        <linearGradient
          id="thor-wallet-c"
          x1="112.996"
          x2="90.628"
          y1="106.79"
          y2="137.711"
          gradientUnits="userSpaceOnUse"
        >
          <stop />
          <stop offset=".512" stopColor="#fff" />
          <stop offset="1" />
        </linearGradient>
        <linearGradient
          id="thor-wallet-d"
          x1="141.371"
          x2="52.09"
          y1="55.122"
          y2="178.51"
          gradientUnits="userSpaceOnUse"
        >
          <stop />
          <stop offset=".439" stopColor="#fff" />
          <stop offset=".53" stopColor="#fff" />
          <stop offset="1" />
        </linearGradient>
      </defs>
      <g clipPath="url(#thor-wallet-clip)">
        <g transform="scale(0.12)">
          <path
            fill="#000"
            fillRule="evenodd"
            d="M100 200c43.82 0 68.18 0 84.09-15.91S200 143.82 200 100s0-68.18-15.91-84.09S143.82 0 100 0 31.82 0 15.91 15.91 0 56.18 0 100s0 68.18 15.91 84.09S56.18 200 100 200"
            clipRule="evenodd"
          />
          <path
            fill="#fff"
            d="M151.485 24.441c-1.934-1.329-4.217-1.585-6.691-1.329L58.32 143.494c1.685 1.46 4.027 1.947 6.342 1.809z"
          />
          <path
            fill="url(#thor-wallet-a)"
            d="M151.485 24.441c-1.934-1.329-4.217-1.585-6.691-1.329L58.32 143.494c1.685 1.46 4.027 1.947 6.342 1.809z"
          />
          <path
            fill="url(#thor-wallet-b)"
            d="M107.178 68.754c-.487-.335-1.059-.395-1.678-.335L83.836 98.583c.421.368 1.007.487 1.592.454l21.757-30.283z"
          />
          <path
            fill="#fff"
            d="M112.944 107.129c-.487-.335-1.06-.395-1.678-.335l-21.664 30.164c.42.369 1.006.487 1.592.454l21.756-30.283z"
          />
          <path
            fill="url(#thor-wallet-c)"
            d="M112.944 107.129c-.487-.335-1.06-.395-1.678-.335l-21.664 30.164c.42.369 1.006.487 1.592.454l21.756-30.283z"
          />
          <path
            fill="#fff"
            d="M141.188 56.473c-1.934-1.33-4.217-1.586-6.691-1.33L48.023 175.526c1.685 1.461 4.027 1.948 6.342 1.809z"
          />
          <path
            fill="url(#thor-wallet-d)"
            d="M141.188 56.473c-1.934-1.33-4.217-1.586-6.691-1.33L48.023 175.526c1.685 1.461 4.027 1.948 6.342 1.809z"
          />
        </g>
      </g>
    </svg>
  );
}
