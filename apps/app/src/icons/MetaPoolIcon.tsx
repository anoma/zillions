import type { ComponentProps } from "react";

// Meta Pool DAO (mpDAO) logo, from Meta Pool's mpdao-token contract
// (https://github.com/Meta-Pool/mpdao-token),
// src/lib.rs, the icon in its token metadata, fitted into a circle.
export function MetaPoolIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="meta-pool-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#meta-pool-clip)">
        <g transform="scale(0.25)">
          <rect width="96" height="96" fill="#fff" rx="48" />
          <path
            fill="#231B51"
            d="M29.224 28.746c-.828-.804-2.215-.217-2.215.937L27 66.677c0 1.173 1.426 1.752 2.243.91l19.41-19.993z"
          />
          <path
            fill="#231B51"
            d="M66.776 28.746c.828-.804 2.215-.217 2.215.937L69 66.677c0 1.173-1.426 1.752-2.243.91l-19.41-19.993z"
          />
        </g>
      </g>
    </svg>
  );
}
