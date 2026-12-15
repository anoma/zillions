import type { ComponentProps } from "react";

// Spark (sparkUSDC vault) logo, from DefiLlama icons
// (https://github.com/DefiLlama/icons),
// assets/protocols/spark.jpg, scaled to 128px and clipped to a circle.
// No vector original is available, so the bitmap is embedded in the SVG.
const SPARK_LOGO =
  "data:image/jpeg;base64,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";

export function SparkIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="spark-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <image
        href={SPARK_LOGO}
        width="24"
        height="24"
        clipPath="url(#spark-clip)"
      />
    </svg>
  );
}
