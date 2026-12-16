import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { FormPage } from "../components/FormPage";
import { FeeRow, PlannedFee } from "../components/PlannedFee";
import { AvailableBalance } from "../components/send/AvailableBalance";
import { MemoField } from "../components/send/MemoField";
import { OrchardNotice } from "../components/send/OrchardNotice";
import { PaymentLinkCreated } from "../components/send/PaymentLinkCreated";
import { PaymentLinkFields } from "../components/send/PaymentLinkFields";
import { PaymentLinkToggle } from "../components/send/PaymentLinkToggle";
import { PrivacyNotice } from "../components/send/PrivacyNotice";
import { RecipientField } from "../components/send/RecipientField";
import { ShieldedTransparentToggle } from "../components/ShieldedTransparentToggle";
import { TransactionReceipt } from "../components/TransactionReceipt";
import { AmountField } from "../components/transfer/AmountField";
import { Breakdown } from "../components/transfer/Breakdown";
import { FormCard } from "../components/transfer/FormCard";
import { type Problem } from "../components/transfer/problem";
import { SubmitBlock } from "../components/transfer/SubmitBlock";
import { useAccount } from "../hooks/useAccount";
import {
  useAddressKind,
  useFreshAddress,
  useTransparentReceiver,
} from "../hooks/useAddresses";
import { useAmountField } from "../hooks/useAmountField";
import { useConfirming } from "../hooks/useConfirming";
import { useGetBalance } from "../hooks/useGetBalance";
import { useCreateLink, useNewLinks } from "../hooks/usePaymentLink";
import {
  planProblem,
  shieldedChangeOf,
  useMaxSend,
  useSend,
  useSendPlan,
} from "../hooks/useSend";
import { useTransparentOnly } from "../hooks/useWallet";
import { isOverBalance, planRecipient } from "../lib/amount";
import { memoProblem } from "../lib/memo";
import { CLAIM_FEE, DESCRIPTION_BYTES } from "../lib/paymentLink";
import { MIGRATION_MINIMUM, zatoshiToZec } from "../lib/utils";
import { spendsOrchard } from "../lib/wallet/send";

export const Route = createFileRoute("/send")({
  component: SendRoute,
});

type SendProblem = Problem<"amount" | "to">;
type Planned = ReturnType<typeof useSendPlan>;

/** The form a "Create more" round starts from. Back to one link: a round is never repeated by mistake. */
type Round = { amount: string; description: string };

/** Each "Create more" mounts a fresh form, so its links get fresh keys. */
function SendRoute() {
  const [round, setRound] = useState<{ n: number; from?: Round }>({ n: 0 });
  return (
    <SendForm
      key={round.n}
      round={round.from}
      onCreateMore={(from) => setRound(({ n }) => ({ n: n + 1, from }))}
    />
  );
}

function SendForm({
  round,
  onCreateMore,
}: {
  round?: Round;
  onCreateMore: (from?: Round) => void;
}) {
  const balance = useGetBalance();
  const transparentOnly = useTransparentOnly();
  const [preferTransparentFrom, setTransparentFrom] = useState(false);
  // A transparent-only account (a Trezor's) pays from transparent only.
  const transparentFrom = transparentOnly === true || preferTransparentFrom;
  const amountField = useAmountField(round?.amount);
  const [isPaymentLink, setIsPaymentLink] = useState(Boolean(round));
  const [count, setCount] = useState(1);
  const [to, setTo] = useState("");
  const [memoOpen, setMemoOpen] = useState(Boolean(round?.description));
  // With a payment link, the message is the link's description.
  const [memoText, setMemoText] = useState(round?.description ?? "");
  const [problem, setProblem] = useState<SendProblem>();
  const amountRef = useRef<HTMLInputElement>(null);
  const toRef = useRef<HTMLInputElement>(null);

  const from = transparentFrom ? "transparent" : "shielded";
  const toKind = useAddressKind(to);
  // A unified address may carry a transparent receiver to pay instead of its
  // shielded ones — what a transparent-only account's keys need.
  const transparentReceiver = useTransparentReceiver(
    isPaymentLink ? undefined : to,
  );
  const hasTransparentReceiver = transparentReceiver ?? false;
  const transparentTo =
    !isPaymentLink &&
    (toKind === "transparent" ||
      (transparentOnly === true && hasTransparentReceiver));
  // The fee depends on the recipient. A payment link has none, and until an
  // address is entered our own stands in, so Max and the fee still work —
  // a transparent-only account's stand-in is its own transparent address,
  // the only fresh one it has.
  const ownTransparent = useAccount().transparent.address;
  const fresh = useFreshAddress();
  const standInTo = (transparentOnly ? ownTransparent : fresh) ?? "";
  const links = useNewLinks(count);
  const link = links?.[0];
  // A round of links: one payment per link, all in one transaction.
  const n = isPaymentLink ? BigInt(count) : 1n;
  const also =
    isPaymentLink && links
      ? links.slice(1).map((l) => ({ to: l.address }))
      : undefined;

  const memoBytes = isPaymentLink ? DESCRIPTION_BYTES : undefined;
  const memoError = memoProblem(memoText, transparentTo, memoBytes);
  // A memo doesn't change the fee, so one the send can't carry is left out of the plan.
  const memo = memoText && !memoError && !isPaymentLink ? memoText : undefined;

  const { typed, isMax } = amountField;
  // A link is funded with its amount plus the claim fee.
  const extra = isPaymentLink ? CLAIM_FEE : 0n;
  const recipient = (max: boolean) =>
    planRecipient({
      to,
      valid: Boolean(toKind),
      isMax: max,
      isPaymentLink,
      standIn: (isPaymentLink && link?.address) || standInTo,
    });
  const planned = useSendPlan(
    {
      from,
      to: recipient(isMax),
      amount: typed > 0n ? typed + extra : typed,
      memo,
      transparentReceiver: transparentOnly,
      also,
    },
    isMax,
    extra,
  );
  const { maxAmount, ceiling } = planned;
  // The plan is undefined while it reloads on each edit; holding the last
  // settled answer keeps the Orchard notice from flickering. Not
  // keepPreviousData: the fee row relies on the plan being undefined to spin.
  const orchardNow = spendsOrchard(planned.plan.data);
  const [orchardSettled, setOrchardSettled] = useState(orchardNow);
  // With Max, the plan waits on the max amount first.
  const reloading = planned.plan.isFetching || (isMax && maxAmount.isFetching);
  if (!reloading && orchardNow !== orchardSettled) {
    setOrchardSettled(orchardNow);
  }
  const { available = 0n, waiting = 0n } = balance.data?.[from] ?? {};
  // Max is the whole balance: what's spendable now, plus what's confirming.
  const most =
    maxAmount.data ?? (maxAmount.isError && waiting ? 0n : undefined);
  // With several links, Max is per link and the confirming funds split between them.
  const amount = isMax
    ? withoutExtra((most ?? 0n) + waiting / n, extra)
    : typed;
  // What Max fills in, worked out before it's clicked so the label shows the same.
  const maxSend = useMaxSend({
    from,
    to: recipient(true),
    memo,
    transparentReceiver: transparentOnly,
    also,
  });
  // null: the fee couldn't be worked out, so there's no amount to offer.
  const sendable = maxSend.isError
    ? null
    : maxSend.data === undefined
      ? undefined
      : withoutExtra(maxSend.data + waiting / n, extra);
  const send = useSend();
  const createLink = useCreateLink(send);

  const overBalance =
    Boolean(balance.data) && isOverBalance(amount * n, available + waiting);
  const confirming =
    waiting > 0n &&
    amount > 0n &&
    !overBalance &&
    (isMax || amount * n > available || Boolean(ceiling));

  const hold = useConfirming(confirming, overBalance);

  // A transparent-only account (a Trezor's) pays transparent addresses only:
  // the device's firmware signs transparent bundles alone, so a payment
  // link — which pays a shielded one-time address — and a recipient with no
  // transparent receiver can't go. Blocked at the button, so no ceremony
  // runs into the signing refusal.
  const blocked =
    transparentOnly === true &&
    (isPaymentLink || (toKind === "shielded" && transparentReceiver === false));
  const blockedMessage = "Trezor devices can only pay transparent addresses.";

  const onSubmit = () => {
    if (blocked) {
      setProblem({ field: "to", message: blockedMessage });
      toRef.current?.focus();
      return;
    }
    const found = submitProblem({
      amount,
      missing: amountField.missing,
      ceiling,
      overBalance,
      isPaymentLink,
      memoError,
      to,
      toKind,
      linkReady: Boolean(links),
    });
    // Memo and fee ceiling problems already show by their fields.
    if (found || memoError || (ceiling && !confirming)) {
      setProblem(found);
      if (found?.field === "amount") amountRef.current?.focus();
      if (found?.field === "to") toRef.current?.focus();
      return;
    }
    setProblem(undefined);
    if (hold.held()) return;
    if (isPaymentLink) {
      createLink.mutate({
        links: links!,
        from,
        amount,
        description: memoText,
      });
      return;
    }
    send.mutate({
      from,
      to,
      amount,
      memo,
      shown: {
        tx_type: "Sent",
        value: -amount,
        from: { pool: from },
        to: { address: to },
        memo,
      },
    });
  };

  if (createLink.shared) {
    return (
      <PaymentLinkCreated
        {...createLink.shared}
        tx={createLink.data}
        error={createLink.error}
        onCreateMore={() =>
          onCreateMore({
            amount: zatoshiToZec(amount),
            description: memoText,
          })
        }
        onTryAgain={() => onCreateMore()}
      />
    );
  }
  if (send.data && !isPaymentLink) {
    return <TransactionReceipt tx={{ ...send.data, status: "Pending" }} />;
  }

  const clear = () => {
    setProblem(undefined);
    hold.reset();
  };
  const amountError = amountErrorOf(problem, overBalance, confirming, planned);
  const toError =
    problem?.field === "to"
      ? problem.message
      : blocked
        ? blockedMessage
        : undefined;
  const formError = formErrorOf(
    problem,
    overBalance || confirming,
    planned,
    createLink.error ?? send.error,
  );
  const planFee = planned.plan.data?.fee;
  const total =
    amount > 0n && planFee !== undefined
      ? (amount + extra) * n + BigInt(planFee)
      : undefined;
  const transparent = transparentFrom || transparentTo;
  // A transparent recipient's amount is public anyway, so Orchard adds nothing to warn about.
  const fromOrchard = transparentTo
    ? false
    : reloading
      ? orchardSettled
      : orchardNow;
  const recipientSet = isPaymentLink || Boolean(toKind);

  return (
    <FormPage title="Send" onSubmit={onSubmit}>
      {transparentOnly === false && (
        <ShieldedTransparentToggle
          id="send-from"
          label="Pay from"
          isTransparent={transparentFrom}
          setIsTransparent={(value) => {
            setTransparentFrom(value);
            clear();
          }}
        />
      )}

      <FormCard
        heading="Amount"
        htmlFor="send-amount"
        className="gap-6"
        aside={
          <div id="send-available">
            <AvailableBalance
              amount={sendable}
              waiting={waiting}
              pool={from}
              onMax={() => {
                if (!isMax) amountField.toggleMax();
                clear();
              }}
            />
          </div>
        }
      >
        <AmountField
          id="send-amount"
          ref={amountRef}
          value={amountField.shown(most === undefined ? undefined : amount)}
          describedBy="send-available"
          error={amountError}
          onChange={(value) => {
            amountField.type(value);
            clear();
          }}
        />
      </FormCard>

      <FormCard
        headingId="send-to"
        heading="To"
        htmlFor={isPaymentLink ? undefined : "send-to-address"}
        aside={
          transparentOnly === false && (
            <PaymentLinkToggle
              active={isPaymentLink}
              onChange={(value) => {
                setIsPaymentLink(value);
                // The count's field closes with the note: never keep a hidden count.
                setCount(1);
                clear();
              }}
            />
          )
        }
      >
        {isPaymentLink ? (
          <PaymentLinkFields
            count={count}
            onCount={(value) => {
              setCount(value);
              clear();
            }}
          />
        ) : (
          <RecipientField
            ref={toRef}
            value={to}
            kind={toKind}
            error={toError}
            onChange={(value) => {
              setTo(value);
              clear();
            }}
          />
        )}
        <MemoField
          open={memoOpen}
          onOpenChange={setMemoOpen}
          memo={memoText}
          onChange={(value) => {
            setMemoText(value);
            clear();
          }}
          toTransparent={transparentTo}
          maxBytes={memoBytes}
          placeholder={
            isPaymentLink ? "Whoever claims the link sees this" : undefined
          }
        />
      </FormCard>

      <Breakdown
        total={total}
        // Closer to the memo than the page's section gap, as in the design.
        className="-mt-2 gap-2 px-2.5 pt-0 border-t-0"
      >
        <FeeRow
          label={
            !isPaymentLink
              ? "Amount"
              : count > 1
                ? `Links (${count} × ${zatoshiToZec(amount)} ZEC)`
                : "Link amount"
          }
          fee={amount > 0n ? amount * n : undefined}
          pending={isMax && maxAmount.isLoading}
        />
        <PlannedFee {...planned} />
        {isPaymentLink && (
          <FeeRow
            label={count > 1 ? "Claim fees" : "Claim fee"}
            fee={CLAIM_FEE * n}
            pending={false}
          />
        )}
      </Breakdown>

      {recipientSet && fromOrchard && (
        <OrchardNotice
          canMigrate={(balance.data?.orchardBalance ?? 0n) >= MIGRATION_MINIMUM}
        />
      )}

      <SubmitBlock
        label={submitLabel(isPaymentLink, amount, count)}
        pending={send.isPending || createLink.isPending}
        pendingLabel={
          isPaymentLink
            ? count > 1
              ? "Creating links..."
              : "Creating link..."
            : "Sending..."
        }
        color={transparent ? "black" : "gold-button"}
        stages={send.stages}
        error={formError}
        blocked={blocked ? blockedMessage : undefined}
        confirming={{
          ...hold,
          waiting,
          verb: isPaymentLink ? "create the link" : "send",
        }}
      >
        {recipientSet && (
          <PrivacyNotice
            transparentFrom={transparentFrom}
            transparentTo={transparentTo}
            fromOrchard={fromOrchard}
            shieldedChange={
              transparentFrom ? shieldedChangeOf(planned.plan.data) : 0n
            }
          />
        )}
      </SubmitBlock>
    </FormPage>
  );
}

/** What's left of `max` once `extra` is set aside. */
function withoutExtra(max: bigint, extra: bigint) {
  return max > extra ? max - extra : 0n;
}

/** The problem blocking a send, unless only the memo or fee ceiling block it: those show by their fields. */
function submitProblem({
  amount,
  missing,
  ceiling,
  overBalance,
  isPaymentLink,
  memoError,
  to,
  toKind,
  linkReady,
}: {
  amount: bigint;
  missing: string;
  ceiling: Planned["ceiling"];
  overBalance: boolean;
  isPaymentLink: boolean;
  memoError: string | undefined;
  to: string;
  toKind: ReturnType<typeof useAddressKind>;
  linkReady: boolean;
}): SendProblem | undefined {
  if (amount <= 0n && !ceiling) return { field: "amount", message: missing };
  if (overBalance) return { field: "amount", message: "Insufficient balance" };
  if (isPaymentLink) {
    if (memoError || linkReady) return undefined;
    return { field: "form", message: "The link is still being made" };
  }
  if (!to) return { field: "to", message: "Set a recipient" };
  if (toKind === null) {
    return { field: "to", message: "Not a valid Zcash address" };
  }
  return undefined;
}

function amountErrorOf(
  problem: SendProblem | undefined,
  overBalance: boolean,
  confirming: boolean,
  planned: Planned,
) {
  if (problem?.field === "amount") return problem.message;
  if (overBalance) return "Insufficient balance";
  if (planned.ceiling && !confirming) return planProblem(planned);
  return undefined;
}

/** A plan error the amount field doesn't already show, or that only waits on confirming funds. */
function formErrorOf(
  problem: SendProblem | undefined,
  quiet: boolean,
  planned: Planned,
  sendError: Error | null,
) {
  if (sendError) return sendError.message;
  if (problem?.field === "form") return problem.message;
  if (planned.ceiling || quiet) return undefined;
  return planProblem(planned);
}

function submitLabel(isPaymentLink: boolean, amount: bigint, count: number) {
  if (isPaymentLink && count > 1) return `Create ${count} payment links`;
  if (isPaymentLink) return "Create payment link";
  if (amount > 0n) return `Send ${zatoshiToZec(amount)} ZEC`;
  return "Send";
}
