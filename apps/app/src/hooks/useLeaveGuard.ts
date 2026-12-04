import { useBlocker } from "@tanstack/react-router";
import { useEffect } from "react";

/**
 * Asks before the user leaves while `active`, for work that leaving would
 * drop or hide. Closing or reloading the tab gets the browser's own prompt,
 * the only text it allows there. Navigating within the app is held instead:
 * `status` turns "blocked" for the caller to show a `LeaveDialog`, settled by
 * `reset` (stay) or `proceed` (leave).
 */
export function useLeaveGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);

  const leaving = useBlocker({
    shouldBlockFn: () => active,
    enableBeforeUnload: false,
    withResolver: true,
  });
  // Done while the dialog was open: nothing left to ask about.
  useEffect(() => {
    if (!active && leaving.status === "blocked") leaving.proceed();
  }, [active, leaving]);

  return leaving;
}
