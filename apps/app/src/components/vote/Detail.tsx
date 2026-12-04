import type { ReactNode } from "react";

/** One term of a definition list: a label over its value. */
export function Detail({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs text-gray-600">{label}</dt>
      <dd className="mt-1 font-medium">{children}</dd>
    </div>
  );
}
