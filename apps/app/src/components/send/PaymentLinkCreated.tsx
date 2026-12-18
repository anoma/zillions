import { PROOF_TOO_LARGE } from "@zillions/keychain-types";
import { type ReactNode } from "react";
import { GoAlert, GoCheck } from "react-icons/go";
import QRCode from "react-qr-code";
import { twMerge } from "tailwind-merge";
import { useGetTransactionHistory } from "../../hooks/useGetTransactionHistory";
import { useLeaveGuard } from "../../hooks/useLeaveGuard";
import {
  usePendingProgress,
  type PendingTx,
} from "../../hooks/usePendingProgress";
import { SpinnerIcon } from "../../icons/SpinnerIcon";
import { zatoshiToZec } from "../../lib/utils";
import { CopyToClipboardControl } from "../CopyToClipboardControl";
import { FormPage } from "../FormPage";
import { LeaveDialog } from "../LeaveDialog";
import { ActionButton } from "../ui/ActionButton";
import { qrClassName } from "../ui/utils";

/**
 * A proof the Keychain couldn't finish, most likely out of memory: its own
 * error, an older Keychain's, or Chrome's when the system killed the
 * Keychain mid-proof.
 */
const tooLarge = (error?: Error | null) =>
  error?.message === PROOF_TOO_LARGE ||
  /The prover stopped answering|message (channel|port) closed/.test(
    error?.message ?? "",
  );

type Props = {
  /** One link, or a round of them, each holding `amount`. */
  urls: string[];
  amount: bigint;
  description: string;
  /** The funding, once broadcast. */
  tx?: PendingTx;
  /** Why the funding failed before it was broadcast. */
  error?: Error | null;
  /** Back to the form for another round, keeping its amount and description. */
  onCreateMore?: () => void;
  /** Back to an empty form, once the funding failed. */
  onTryAgain?: () => void;
};

/**
 * The link, shown as soon as the Keychain approves its funding, while that
 * funding is still proved, broadcast and mined. Whoever opens it early sees
 * the money on its way.
 */
export function PaymentLinkCreated({
  tx,
  urls,
  amount,
  description,
  error,
  onCreateMore,
  onTryAgain,
}: Props) {
  const many = urls.length > 1;
  // The history entry moves from Pending to Confirmed, or Expired, as sync runs.
  const funding = useGetTransactionHistory().data?.find(
    (t) => t.txid === tx?.txid,
  );
  // Closing the tab before the broadcast drops the funding. Navigating
  // within the app doesn't, but it leaves the only page showing the link.
  const sending = !tx && !error;
  const leaving = useLeaveGuard(sending);
  const zec = `${zatoshiToZec(amount * BigInt(urls.length))} ZEC`;

  if (error || funding?.status === "Expired") {
    return (
      <FormPage title={many ? "Links not created" : "Link not created"}>
        <div
          role="alert"
          className="px-5 py-4 flex items-start gap-3 rounded-lg bg-red-700/10"
        >
          <GoAlert
            aria-hidden="true"
            className="size-4 shrink-0 mt-0.5 text-red-700"
          />
          <div className="flex flex-col gap-1">
            {tooLarge(error) ? (
              <p className="text-sm">
                This computer ran out of memory making{" "}
                {many ? `${urls.length} links` : "the link"} at once, so{" "}
                {many ? "they hold" : "it holds"} nothing and the {zec} stayed
                in your wallet.{" "}
                {many ? "Try again with fewer links." : "Try again."}
              </p>
            ) : (
              <p className="text-sm">
                {error
                  ? `The payment into the ${many ? "links" : "link"} failed`
                  : `The network didn't take the payment into the ${many ? "links" : "link"} in time`}
                , so {many ? "they hold" : "the link holds"} nothing and the{" "}
                {zec} stayed in your wallet. Don't share{" "}
                {many ? "them; create new links" : "it; create a new link"}.
              </p>
            )}
            {error && <p className="text-xs text-gray-600">{error.message}</p>}
          </div>
        </div>
        {onTryAgain && (
          <ActionButton
            type="button"
            size="sm"
            outlineColor="black"
            className="self-center"
            onClick={onTryAgain}
          >
            Try again
          </ActionButton>
        )}
      </FormPage>
    );
  }

  const confirmed = funding?.status === "Confirmed";
  const reached = confirmed ? 3 : tx ? 2 : 1;
  return (
    <FormPage
      title={
        many
          ? `${urls.length} payment links ${confirmed ? "ready" : "created"}`
          : confirmed
            ? "Payment link ready"
            : "Payment link created"
      }
    >
      <p className="-mt-2 text-center text-3xl font-semibold tracking-tight">
        {many ? `${zatoshiToZec(amount)} ZEC each` : zec}
      </p>
      <Steps reached={reached} />
      <p role="status" className="-mt-1 mb-4 text-center text-xs text-gray-600">
        {confirmed ? (
          "In the link and ready to claim."
        ) : tx ? (
          <Confirming tx={funding ?? tx} />
        ) : (
          "The Keychain is making this payment's proof. Keep this page open until it's sent."
        )}
      </p>
      {many ? (
        <LinkList urls={urls} amount={amount} description={description} />
      ) : (
        <LinkShare url={urls[0]} description={description} />
      )}
      {/* Only once broadcast: before, leaving would lose the links. */}
      {onCreateMore && tx && (
        <ActionButton
          type="button"
          size="sm"
          outlineColor="black"
          className="self-center"
          onClick={onCreateMore}
        >
          Create more
        </ActionButton>
      )}
      {leaving.status === "blocked" && (
        <LeaveDialog onStay={leaving.reset} onLeave={leaving.proceed}>
          The Keychain is still making the proof for this payment, which can
          take a little while. The payment goes on if you leave, but the link is
          only shown here: to see it again, open the payment in Transactions
          once it's confirmed.
        </LeaveDialog>
      )}
    </FormPage>
  );
}

function Confirming({ tx }: { tx: PendingTx }) {
  const { detail } = usePendingProgress(tx);
  return <>Sent. Waiting for the network to confirm it · {detail}</>;
}

const STEPS = ["Approved", "Sent", "Confirmed"];

/** Where the funding is: approved, broadcast, then mined. The first `reached` are done, the next one in progress. */
function Steps({ reached }: { reached: number }) {
  return (
    <ol className="mx-auto w-full max-w-80 grid grid-cols-3 pt-2">
      {STEPS.map((label, i) => {
        const done = i < reached;
        const active = i === reached;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className="relative flex flex-col items-center gap-2"
          >
            {i > 0 && (
              <span
                aria-hidden="true"
                className={twMerge(
                  "absolute top-2.5 right-1/2 w-full h-px bg-line",
                  i <= reached && "bg-gold",
                )}
              />
            )}
            <span
              className={twMerge(
                "relative z-10 size-5 grid place-items-center rounded-full bg-surface",
                done && "bg-gold text-white",
                !done && !active && "border border-line",
              )}
            >
              {done ? (
                <GoCheck aria-hidden="true" className="size-3" />
              ) : active ? (
                <SpinnerIcon aria-hidden="true" className="size-5 text-gold" />
              ) : null}
            </span>
            <span
              className={twMerge(
                "text-xs",
                done || active ? "font-medium" : "text-gray-600",
              )}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** A link to hand on: its QR code, Copy, Share, and what holding it means. */
export function LinkShare({
  url,
  description,
}: {
  url: string;
  description?: string;
}) {
  const canShare = typeof navigator.share === "function";

  return (
    <>
      <section
        aria-label="Your payment link"
        className="flex flex-col items-center gap-4"
      >
        <div className="w-fit flex flex-col items-center gap-3 rounded-2xl bg-card p-5 pb-4">
          <QRCode
            size={208}
            value={url}
            bgColor="transparent"
            fgColor="#000000"
            level="M"
            title="QR code of the payment link"
            className={qrClassName}
          />
          {description && (
            <p className="max-w-52 text-center text-sm text-neutral-700 break-words">
              {description}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <CopyToClipboardControl
            value={url}
            className="gap-2 px-4 py-2 rounded-full text-sm font-medium transition-colors duration-300 hover:bg-gold/15"
            iconClassName="size-4"
          >
            Copy link
          </CopyToClipboardControl>
          {canShare && (
            <ActionButton
              type="button"
              size="sm"
              className="py-2"
              outlineColor="black"
              onClick={() => {
                // Closing the share sheet rejects; there's nothing to report.
                navigator.share({ url }).catch(() => {});
              }}
            >
              Share
            </ActionButton>
          )}
        </div>
      </section>

      <Note>
        The link is cash: anyone who has it can claim the money. Share it
        privately; chat previews, screenshots and QR codes all count as sharing.
        Copy it before leaving this page.
      </Note>
    </>
  );
}

/**
 * A round of links: Copy all (one per line) and a CSV download, then the list.
 * ponytail: no QR codes per link; a printable sheet when an event needs one.
 */
export function LinkList({
  urls,
  amount,
  description,
}: {
  urls: string[];
  amount: bigint;
  description: string;
}) {
  const csv = [
    "link,amount,description",
    ...urls.map(
      (url) =>
        `${url},${zatoshiToZec(amount)},"${description.replace(/"/g, '""')}"`,
    ),
  ].join("\n");
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "payment-links.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <section aria-label="Your payment links" className="flex flex-col gap-3">
        <div className="flex items-center justify-center gap-3">
          <CopyToClipboardControl
            value={urls.join("\n")}
            className="gap-2 px-4 py-2 rounded-full text-sm font-medium transition-colors duration-300 hover:bg-gold/15"
            iconClassName="size-4"
          >
            Copy all
          </CopyToClipboardControl>
          <ActionButton
            type="button"
            size="sm"
            outlineColor="black"
            onClick={download}
          >
            Download CSV
          </ActionButton>
        </div>
        <ol className="max-h-80 overflow-y-auto flex flex-col gap-1 rounded-2xl bg-card p-3 text-xs">
          {urls.map((url, i) => (
            <li key={url} className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-right text-gray-600">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono">{url}</span>
              <CopyToClipboardControl
                value={url}
                className="shrink-0"
                iconClassName="size-3.5"
              />
            </li>
          ))}
        </ol>
      </section>

      <Note>
        Each link is cash: anyone who has it can claim its money. Share them
        privately, one per person, and keep the CSV safe. Copy or download them
        before leaving this page.
      </Note>
    </>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p
      role="note"
      className="px-2 text-center text-xs text-neutral-500 text-balance"
    >
      {children}
    </p>
  );
}
