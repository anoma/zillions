import type { CSSProperties, ReactNode } from "react";
import { twMerge } from "tailwind-merge";
import { usePartyPool } from "../hooks/usePartyPool";
import { ArrowRightIcon } from "../icons/ArrowRightIcon";
import { ExternalLinkIcon } from "../icons/ExternalLinkIcon";
import { CLAIM_FEE } from "../lib/paymentLink";
import { fitFontSize, transactionValue, zatoshiToZec } from "../lib/utils";
import type { PublicActivity } from "../lib/wallet/activity";
import { explorerUrl } from "../lib/wallet/explorer";
import type { Activity, Party } from "../lib/wallet/types";
import { AddressBadge, DestinationBadge } from "./AddressBadge";
import { CopyToClipboardControl } from "./CopyToClipboardControl";
import { FormPage } from "./FormPage";
import { FeeRow } from "./PlannedFee";
import { ReceiptMark } from "./receipt/ReceiptMark";
import { PrivacyNotice } from "./send/PrivacyNotice";
import { Breakdown } from "./transfer/Breakdown";
import { ZecValue } from "./ZecValue";

export type TransactionReceiptCardProps = {
  tx: Pick<
    Activity,
    | "txid"
    | "tx_type"
    | "value"
    | "fee"
    | "status"
    | "timestamp"
    | "from"
    | "to"
    | "self"
    | "link"
    | "links"
  > &
    Partial<Pick<Activity, "confirmations">> & {
      memo?: string;
    };
  /** Placed over the column's top left, see `FormPage`. */
  back?: ReactNode;
  /** Goes last, under the transaction hash. */
  children?: ReactNode;
};

const TITLE = {
  Sent: "Transaction Sent",
  Received: "Funds Received",
  Shielded: "Funds Shielded",
  Unshielded: "Funds Unshielded",
  Migrated: "Funds Migrated",
  Prepared: "Migration Prepared",
} as const;

function titleOf(tx: TransactionReceiptCardProps["tx"]) {
  if (tx.status === "Expired") return "Transaction Expired";
  if (tx.links) return `${tx.links} Payment Links Created`;
  return tx.link ? "Payment Link Created" : TITLE[tx.tx_type];
}

/** How private the transfer was, once both sides' pools are known. */
function ReceiptPrivacy({ from, to }: { from: Party; to: Party }) {
  const fromPool = usePartyPool(from);
  const toPool = usePartyPool(to);
  if (!fromPool || !toPool) return null;
  return (
    <PrivacyNotice
      past
      transparentFrom={fromPool === "transparent"}
      transparentTo={toPool === "transparent"}
    />
  );
}

/** Every address on a side that has several, each recipient with what it got. */
function PartyList({ label, party }: { label: string; party: Party }) {
  if (!("address" in party) || !party.more) return null;
  return (
    <div className="flex flex-col gap-2 text-xs font-medium">
      <div>{label}</div>
      <div className="px-4 py-3 flex flex-col gap-2 rounded-[10px] border border-line-strong">
        {[party, ...party.more].map(({ address, value }) => (
          <div
            key={address}
            className="grid grid-cols-[1fr_auto] items-center gap-2"
          >
            <CopyToClipboardControl
              value={address}
              className="justify-between gap-2"
              iconClassName="size-4"
            >
              <span className="font-normal tracking-tight wrap-anywhere">
                {address}
              </span>
            </CopyToClipboardControl>
            {value !== undefined && <ZecValue zat={value} />}
          </div>
        ))}
      </div>
    </div>
  );
}

function TimeAndParties({
  tx,
}: {
  tx: Pick<Activity, "timestamp" | "from" | "to" | "link" | "links">;
}) {
  return (
    <>
      {tx.timestamp && (
        <time className="text-xs text-gray-600">
          {new Date(Number(tx.timestamp) * 1000).toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </time>
      )}
      {/* An address box doesn't fit half a phone-wide column: stack them there. */}
      <div className="@container mt-6 w-full">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 @max-md:grid-cols-1">
          <span className="sr-only">From</span>
          <AddressBadge party={tx.from} copyable pill />
          <span className="sr-only">to</span>
          <ArrowRightIcon
            aria-hidden="true"
            className="size-4 mx-auto text-black/40 @max-md:rotate-90"
          />
          <DestinationBadge tx={tx} pill />
        </div>
      </div>
    </>
  );
}

/**
 * A labelled value in a receipt's details that copies itself when pressed.
 * `valueClassName` sets how the value is set: tightly, as a hash or address
 * is, unless told otherwise.
 */
export function CopyField({
  label,
  value,
  valueClassName = "tracking-tight",
  style,
}: {
  label: string;
  value: string;
  valueClassName?: string;
  style?: CSSProperties;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-xs font-medium">{label}</div>
      <CopyToClipboardControl
        value={value}
        className="justify-between gap-4 px-4 py-3 rounded-[10px] border border-line-strong transition-colors duration-300 hover:border-black/40"
        iconClassName="size-4"
      >
        <span className="@container min-w-0 flex-1" style={style}>
          <span
            className={twMerge("block text-xs wrap-anywhere", valueClassName)}
          >
            {value}
          </span>
        </span>
      </CopyToClipboardControl>
    </div>
  );
}

/** "View on explorer", under a receipt's details, opening `href` in a new tab. */
export function ExplorerLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1 self-center inline-flex items-center gap-1 text-[10px] font-medium rounded-sm underline decoration-transparent underline-offset-2 transition-colors duration-300 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
    >
      View on explorer
      <ExternalLinkIcon aria-hidden="true" className="size-2.5" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

function TxHash({ txid, onExplorer }: { txid: string; onExplorer: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <CopyField
        label="Transaction hash"
        value={txid}
        // One line from tablet width up, shrunk to fit; a phone wraps it, as
        // one line there would be too small to read.
        valueClassName="tracking-tight sm:whitespace-nowrap sm:text-(length:--fit)"
        style={{ "--fit": fitFontSize(txid.length, "12px") } as CSSProperties}
      />
      {onExplorer && <ExplorerLink href={explorerUrl(txid)} />}
    </div>
  );
}

export function TransactionReceiptCard({
  tx,
  back,
  children,
}: TransactionReceiptCardProps) {
  // Unsigned: the title already says which way it went.
  const { value } = transactionValue(tx);
  // +2 for the half-size " ZEC" suffix.
  const valueChars = zatoshiToZec(value).length + 2;
  // The last row is what the whole transaction comes to.
  const links = BigInt(tx.links ?? 1);
  const claimFees = CLAIM_FEE * links;
  const rows = tx.link
    ? ([
        [
          tx.links
            ? `Links (${tx.links} × ${zatoshiToZec(-tx.value / links)} ZEC)`
            : "Link amount",
          -tx.value,
        ],
        [tx.links ? "Claim fees" : "Claim fee", claimFees],
        ["Transaction fee", tx.fee],
        ["Total spent", -tx.value + claimFees + tx.fee],
      ] as const)
    : (
        {
          Shielded: [
            ["Sent from Transparent", tx.value + tx.fee],
            ["Transaction fee", tx.fee],
            ["Received in Shielded", tx.value],
          ],
          Unshielded: [
            ["Received in Transparent", tx.value],
            ["Transaction fee", tx.fee],
            ["Deducted from Shielded", tx.value + tx.fee],
          ],
          Sent: [
            ["Recipient received", -tx.value],
            ["Transaction fee", tx.fee],
            ["Total spent", -tx.value + tx.fee],
          ],
          Received: [],
          Migrated: [
            ["Moved", tx.value],
            ["Transaction fee", tx.fee],
            ["Total spent", tx.value + tx.fee],
          ],
          Prepared: [
            ["Split into standard amounts", tx.value],
            ["Transaction fee", tx.fee],
            ["Total spent", tx.value + tx.fee],
          ],
        } as const
      )[tx.tx_type];
  const total = rows.at(-1);
  // Until its block is fetched, a shielded transaction has only a placeholder id.
  const onExplorer = /^[0-9a-f]{64}$/.test(tx.txid);

  return (
    <FormPage
      before={back}
      title={
        <>
          <ReceiptMark expired={tx.status === "Expired"} />
          {titleOf(tx)}
        </>
      }
    >
      {/* Reads as the title's subline: pulled in past the page's section gap. */}
      <section
        aria-label="Transaction"
        className="-mt-6 flex flex-col items-center text-center"
      >
        <div
          className="py-1 leading-none font-medium"
          style={{ fontSize: fitFontSize(valueChars, "5.5rem") }}
        >
          <ZecValue zat={value} />
        </div>
        <TimeAndParties tx={tx} />
      </section>

      <div>
        {total && (
          <Breakdown
            label={total[0]}
            total={total[1]}
            className="px-0 pt-0 border-t-0"
          >
            {rows.slice(0, -1).map(([label, zat]) => (
              <FeeRow key={label} label={label} fee={zat} pending={false} />
            ))}
          </Breakdown>
        )}
        <ReceiptPrivacy from={tx.from} to={tx.to} />
      </div>

      <div className="-mt-3.5 flex flex-col gap-6 pt-7 border-t border-line-strong">
        <PartyList label="Senders" party={tx.from} />
        {!tx.link && <PartyList label="Recipients" party={tx.to} />}
        {tx.memo && (
          <CopyField
            label="Message"
            value={tx.memo}
            valueClassName="whitespace-pre-wrap"
          />
        )}
        <TxHash txid={tx.txid} onExplorer={onExplorer} />
      </div>

      {children}
    </FormPage>
  );
}

export function PublicReceiptCard({
  tx,
  back,
}: {
  tx: PublicActivity;
  back?: ReactNode;
}) {
  return (
    <FormPage title="Transaction receipt" before={back}>
      <p className="px-4 py-3 rounded-[10px] bg-white dark:bg-card text-xs text-center text-gray-600">
        This transaction isn't in your wallet. Only its public details are
        shown.
      </p>
      <section
        aria-label="Transaction"
        className="flex flex-col items-center gap-1 text-center"
      >
        {!tx.block_height && (
          <div className="text-sm font-medium">Processing</div>
        )}
        <TimeAndParties tx={tx} />
      </section>

      {tx.fee !== undefined && (
        <section aria-label="Summary" className="flex flex-col gap-1.5">
          <FeeRow fee={tx.fee} pending={false} />
        </section>
      )}

      <div className="flex flex-col gap-6">
        <PartyList label="Senders" party={tx.from} />
        <PartyList label="Recipients" party={tx.to} />
        <TxHash txid={tx.txid} onExplorer />
      </div>
    </FormPage>
  );
}
