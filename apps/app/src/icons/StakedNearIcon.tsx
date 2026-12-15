import type { ComponentProps } from "react";

// Meta Pool staked NEAR (stNEAR) logo, from @ref-finance/ref-sdk
// (https://www.npmjs.com/package/@ref-finance/ref-sdk, MIT),
// the icon in its meta-pool.near token metadata, fitted into a circle.
export function StakedNearIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="staked-near-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#staked-near-clip)">
        <g transform="scale(0.25)">
          <rect width="96" height="96" fill="#fff" rx="48" />
          <path
            fill="#231B51"
            fillRule="evenodd"
            d="m48 20-6.742 6.743L48 33.486l6.743-6.743zM37.282 30.719l-6.567 6.566L48 54.571l17.285-17.286-6.566-6.566-10.72 10.719zM26.738 41.26l-6.743 6.743L48 76.008l28.005-28.004-6.743-6.743L48 62.522z"
            clipRule="evenodd"
          />
        </g>
      </g>
    </svg>
  );
}
