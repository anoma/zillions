import type { ComponentProps } from "react";

// Meta Pool DAO (mpDAO) logo, traced to vector from the PNG supplied for the
// swap dialog, on a circular background.
export function MetaPoolIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="meta-pool-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#meta-pool-clip)">
        <circle cx="12" cy="12" r="12" fill="#0C2246" />
        <path
          fill="#CEFF1A"
          fillRule="evenodd"
          d="M6.598 14.096L5.537 13.031L5.533 13.020L5.530 13.009L7.675 10.864L9.820 8.719L9.835 8.719L9.850 8.719L10.910 9.779L11.971 10.840L12 10.840L12.029 10.840L13.090 9.779L14.150 8.719L14.165 8.719L14.180 8.719L16.324 10.863L18.469 13.008L18.469 13.019L18.469 13.031L17.401 14.099L16.334 15.166L16.309 15.160L16.283 15.153L15.229 14.098L14.174 13.043L14.159 13.043L14.144 13.043L13.084 14.104L12.024 15.164L12.003 15.164L11.982 15.164L10.927 14.109L9.873 13.054L9.850 13.048L9.826 13.042L8.766 14.103L7.705 15.164L7.682 15.162L7.658 15.160L6.598 14.096Z"
        />
      </g>
    </svg>
  );
}
