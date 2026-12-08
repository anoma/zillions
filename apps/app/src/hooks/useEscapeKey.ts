import { useEffect, useRef } from "react";

/** Calls `onEscape` when Escape is pressed anywhere on the page. */
export function useEscapeKey(onEscape: () => void) {
  // Callers pass inline functions; reading the latest one through a ref
  // keeps the listener from being re-added on every render.
  const latest = useRef(onEscape);
  useEffect(() => {
    latest.current = onEscape;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && latest.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}
