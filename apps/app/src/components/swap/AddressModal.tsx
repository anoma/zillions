import { useId, useState } from "react";
import { twMerge } from "tailwind-merge";
import { Modal } from "../ui/Modal";
import { placeholderClassName } from "../ui/utils";
import { GoldButton } from "./GoldButton";

/** Asks for an address; "Add" hands it back. */
export function AddressModal({
  title,
  description,
  placeholder,
  value,
  validate,
  onSubmit,
  onClose,
}: {
  title: string;
  description: string;
  placeholder: string;
  value: string;
  /** Why the address can't be used, if it can't. */
  validate?: (address: string) => string | undefined;
  onSubmit: (address: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const address = draft.trim();
  const error = address ? validate?.(address) : undefined;
  const errorId = useId();

  return (
    <Modal title={title} onClose={onClose} className="max-w-100">
      <form
        className="flex flex-col px-7 pt-5 pb-7"
        onSubmit={(e) => {
          e.preventDefault();
          if (address && !error) onSubmit(address);
        }}
      >
        <p className="text-xs font-medium">{description}</p>
        <input
          aria-label={title}
          type="text"
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={twMerge(
            "mt-3 h-14 w-full rounded-[5px] bg-card px-4 font-medium outline-none text-ellipsis",
            "dark:bg-surface focus-visible:outline-2 focus-visible:outline-black/20",
            // 16px on phones: iOS zooms into any smaller field on focus.
            "text-base sm:text-xs",
            placeholderClassName,
            error &&
              "outline-2 outline-red-700/60 focus-visible:outline-red-700/60",
          )}
        />
        {error && (
          <p
            id={errorId}
            role="alert"
            className="mt-2 text-xs font-medium text-red-700 motion-safe:animate-fade-in"
          >
            {error}
          </p>
        )}
        <GoldButton
          type="submit"
          disabled={!address || Boolean(error)}
          className="mt-6 h-11"
        >
          Add
        </GoldButton>
      </form>
    </Modal>
  );
}
