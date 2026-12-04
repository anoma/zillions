import { twMerge } from "tailwind-merge";
import { LinkIcon } from "../../icons/LinkIcon";
import { Toggle } from "../Toggle";

/** The "Payment link" switch in the To card's heading row. */
export function PaymentLinkToggle({
  active,
  onChange,
}: {
  active: boolean;
  onChange: (active: boolean) => void;
}) {
  return (
    <div className="group/link -my-1 flex items-center gap-2 py-1 pl-3 pr-1 rounded-full transition-colors duration-300 hover:bg-gold/15">
      <label
        htmlFor="send-payment-link"
        className="flex items-center gap-1.5 text-xs font-medium cursor-pointer select-none"
      >
        <LinkIcon className="size-3.5 transition-transform duration-300 group-hover/link:-rotate-12" />
        Payment link
      </label>
      <Toggle
        id="send-payment-link"
        active={active}
        className={twMerge(
          "h-[26px] w-[45px] p-1 border-0 transition-colors duration-300",
          active ? "bg-gold" : "bg-white dark:bg-line-strong",
        )}
        toggleClassname="bg-black duration-300"
        onChange={onChange}
      />
    </div>
  );
}
