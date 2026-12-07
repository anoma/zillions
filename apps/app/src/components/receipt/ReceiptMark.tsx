import { LuCheck, LuX } from "react-icons/lu";
import { twMerge } from "tailwind-merge";

/** The receipt's mark above its title: a green check, or a grey cross once it expired unmined. */
export function ReceiptMark({ expired }: { expired?: boolean }) {
  const Icon = expired ? LuX : LuCheck;
  return (
    <span
      aria-hidden="true"
      className={twMerge(
        "mx-auto mt-10 mb-3 size-16.5 grid place-items-center rounded-full",
        expired
          ? "bg-black/10 text-neutral-700"
          : "bg-[#9dee2a]/50 text-neutral-700",
      )}
    >
      <Icon className="size-12.5" />
    </span>
  );
}
