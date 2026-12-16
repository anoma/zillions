import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { LuArrowLeft } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { focusRingClassName } from "./ui/utils";

/** "Back" to the page before, when the app has one to go back to: none for a link opened directly. */
export function BackButton({ className }: { className?: string }) {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  if (!canGoBack) return null;
  return (
    <button
      type="button"
      onClick={() => router.history.back()}
      className={twMerge(
        "inline-flex items-center gap-1.5 rounded-sm cursor-pointer text-sm font-medium text-gray-600 transition-colors duration-300 hover:text-black",
        focusRingClassName,
        className,
      )}
    >
      <LuArrowLeft aria-hidden="true" className="size-4" />
      Back
    </button>
  );
}
