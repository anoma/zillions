import type { KeptTxSummary } from "@zillions/keychain-types";
import { twMerge } from "tailwind-merge";
import { useKeptPayments } from "../hooks/useKeptPayments";
import { shortenAddress } from "../lib/utils";
import { ActionButton } from "./ui/ActionButton";
import { textButtonClassName } from "./ui/utils";
import { ZecValue } from "./ZecValue";

const what = (summary: KeptTxSummary | undefined) => {
  if (!summary) return "A payment";
  const amount = <ZecValue zat={BigInt(summary.amount)} />;
  if (summary.purpose === "claim") return <>Claim of a {amount} link</>;
  if (summary.link) return <>Payment link of {amount}</>;
  if (summary.to) {
    return (
      <>
        {amount} to {shortenAddress(summary.to)}
      </>
    );
  }
  return <>Transfer of {amount} within your account</>;
};

/** Home's warning for payments the Keychain proved that no page broadcast. */
export function KeptPayments() {
  const { payments, send, discard } = useKeptPayments();
  if (payments.length === 0) return null;
  const one = payments.length === 1;
  const busy = send.isPending || discard.isPending;
  const error = send.error ?? discard.error;

  return (
    <div className="px-10 pt-4 max-sm:px-6">
      <section
        aria-label="Payments not sent"
        className="p-5 flex flex-col gap-4 rounded-3xl border border-line bg-card dark:text-black"
      >
        <div>
          <div className="font-medium">
            {one ? "A payment wasn't sent" : "Some payments weren't sent"}
          </div>
          <p className="text-sm text-neutral-600">
            Zillions closed before sending {one ? "it" : "them"}. Send only what
            you haven't made again since.
          </p>
        </div>
        <ul className="flex flex-col divide-y divide-line">
          {payments.map((payment) => (
            <li
              key={payment.id}
              className="py-3 first:pt-0 last:pb-0 flex max-sm:flex-col sm:items-center gap-3"
            >
              <span className="flex-1 min-w-0 text-sm font-medium">
                {what(payment.summary)}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => discard.mutate(payment)}
                className={twMerge(textButtonClassName, "text-sm font-medium")}
              >
                Discard
              </button>
              <ActionButton
                size="sm"
                className="w-32"
                disabled={busy}
                onClick={() => send.mutate(payment)}
              >
                Send
              </ActionButton>
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-xs text-red-700">
            {error.message}
          </p>
        )}
      </section>
    </div>
  );
}
