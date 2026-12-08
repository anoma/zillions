import { twMerge } from "tailwind-merge";
import { WalletCardsIcon } from "../../icons/WalletCardsIcon";
import { shortenAddress } from "../../lib/utils";
import { textButtonClassName } from "../ui/utils";
import { AddressModal } from "./AddressModal";

/** "Add … address" under an amount, or the address once given; either opens the address modal. */
export function AddressControl({
  label,
  title,
  description,
  placeholder,
  value,
  validate,
  onChange,
  open,
  setOpen,
}: {
  label: string;
  title: string;
  description: string;
  placeholder: string;
  value: string;
  validate?: (address: string) => string | undefined;
  onChange: (value: string) => void;
  /** Whether the address modal is open; the form's button opens it too. */
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  return (
    <div className="flex justify-end">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={value ? `${title}: ${value}` : undefined}
        title={value || undefined}
        onClick={() => setOpen(true)}
        className={twMerge(
          textButtonClassName,
          "flex items-center gap-1.5 text-xs font-semibold",
        )}
      >
        <WalletCardsIcon aria-hidden="true" className="size-4" />
        {value ? shortenAddress(value, 7, 5) : label}
      </button>
      {open && (
        <AddressModal
          title={title}
          description={description}
          placeholder={placeholder}
          value={value}
          validate={validate}
          onSubmit={(address) => {
            onChange(address);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
