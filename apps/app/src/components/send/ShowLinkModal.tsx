import type { UseMutationResult } from "@tanstack/react-query";
import { useEffect } from "react";
import { SpinnerIcon } from "../../icons/SpinnerIcon";
import { isDismissalCooldown } from "../../lib/keychain/keychain";
import { Modal } from "../ui/Modal";
import { textButtonClassName } from "../ui/utils";
import { LinkList, LinkShare } from "./PaymentLinkCreated";

const COOLDOWN_RETRY_MS = 3_000;

/** Walks through the Keychain approval that opens sent links, then shows them. */
export function ShowLinkModal({
  reveal,
  links,
  amount,
  description,
  onClose,
}: {
  reveal: UseMutationResult<string[], Error, void>;
  links: number;
  amount: bigint;
  description?: string;
  onClose: () => void;
}) {
  const many = links > 1;
  const { error, mutate } = reveal;
  const cooling = isDismissalCooldown(error);

  // A refused request doesn't count as a dismissal, so asking again each few
  // seconds opens the window as soon as the Keychain allows.
  useEffect(() => {
    if (!cooling) return;
    const timer = setTimeout(() => mutate(), COOLDOWN_RETRY_MS);
    return () => clearTimeout(timer);
  }, [cooling, error, mutate]);

  return (
    <Modal
      title={many ? `${links} payment links` : "Payment link"}
      onClose={onClose}
      className={many ? "max-w-140" : "max-w-110"}
    >
      <div className="flex flex-col gap-5 px-7 pt-6 pb-7">
        {reveal.data && many ? (
          <LinkList
            urls={reveal.data}
            amount={amount}
            description={description ?? ""}
          />
        ) : reveal.data ? (
          <LinkShare url={reveal.data[0]} description={description} />
        ) : (
          <>
            <ol className="flex flex-col gap-3 text-sm list-decimal pl-5 marker:text-gray-500">
              <li>
                A Keychain window opens to show{" "}
                {many ? `these ${links} links` : "this link"} again.
              </li>
              <li>Check it names this payment, then approve.</li>
              <li>
                {many
                  ? "The links appear here, to copy or download."
                  : "The link and its QR code appear here."}
              </li>
            </ol>
            {reveal.isPending ? (
              <div role="status" className="flex flex-col items-center gap-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <SpinnerIcon className="size-4 text-gold" />
                  Waiting for your approval
                </p>
                <p className="text-center text-xs text-gray-500">
                  Can't see the window? It may be behind this one; the Keychain
                  icon in your toolbar shows a pending count.
                </p>
              </div>
            ) : cooling ? (
              <p
                role="status"
                className="flex items-center justify-center gap-2 text-sm font-medium"
              >
                <SpinnerIcon className="size-4 text-gold" />
                Opening the Keychain window again…
              </p>
            ) : (
              <div className="flex flex-col items-center gap-2">
                {reveal.error && (
                  <p role="alert" className="text-center text-sm text-red-700">
                    {reveal.error.message}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => reveal.mutate()}
                  className={`${textButtonClassName} text-sm font-medium`}
                >
                  Open the Keychain window again
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
