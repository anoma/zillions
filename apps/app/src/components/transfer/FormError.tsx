import type { ReactNode } from "react";

export function FormError({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="mt-4 text-red-700 text-center motion-safe:animate-fade-in"
    >
      {children}
    </div>
  );
}
