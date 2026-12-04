import { twMerge } from "tailwind-merge";
import { WalletCardsIcon } from "../../icons/WalletCardsIcon";
import { inputClassName, textButtonClassName } from "../ui/utils";

/**
 * "Add … address" under an amount; once opened, the address field. The field
 * stays while it holds an address.
 */
export function AddressControl({
  id,
  label,
  placeholder,
  open,
  onOpen,
  value,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  open: boolean;
  onOpen: () => void;
  value: string;
  onChange: (value: string) => void;
}) {
  if (!open) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onOpen}
          className={twMerge(
            textButtonClassName,
            "flex items-center gap-1.5 text-xs font-semibold",
          )}
        >
          <WalletCardsIcon aria-hidden="true" className="size-4" />
          {label}
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5 motion-safe:animate-fade-in">
      <input
        id={id}
        aria-label={label.replace(/^Add r/, "R")}
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={!value}
        autoComplete="off"
        spellCheck={false}
        className={twMerge(
          inputClassName,
          // 16px on phones: iOS zooms into any smaller field on focus.
          "h-11 text-base sm:text-sm text-ellipsis",
        )}
      />
    </div>
  );
}
