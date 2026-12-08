import { twMerge } from "tailwind-merge";
import { useGetBalance } from "../hooks/useGetBalance";
import { useTransparentOnly } from "../hooks/useWallet";
import { ArrowDownIcon } from "../icons/ArrowDownIcon";
import { ArrowUpIcon } from "../icons/ArrowUpIcon";
import { fitFontSize, zatoshiToZec } from "../lib/utils";
import { PageError } from "./PageError";
import { PageLoader } from "./PageLoader";
import { Tooltip } from "./Tooltip";
import { ActionButton } from "./ui/ActionButton";
import { sectionLabelClassName } from "./ui/utils";
import { ZecValue } from "./ZecValue";

const quickActionClassName =
  "w-56 h-9.5 py-0 text-[15px] tracking-[0.015em] max-sm:flex-1";

export function TotalBalance() {
  const balance = useGetBalance();
  const transparentOnly = useTransparentOnly();

  // Which pools the account has decides the split below: wait for the answer.
  if (balance.isPending || transparentOnly === undefined) {
    return <PageLoader />;
  }

  if (!balance.isSuccess) {
    return <PageError>{String(balance.error)}</PageError>;
  }

  const shieldedBalance = balance.data.shielded.balance;
  const transparentBalance = balance.data.transparent.balance;
  const totalBalance = shieldedBalance + transparentBalance;
  // +2 for the half-size " ZEC" suffix.
  const totalChars = zatoshiToZec(totalBalance).length + 2;

  const pools = shieldedBalance + transparentBalance;
  const shieldedShare =
    pools > 0n ? Number((shieldedBalance * 1000n) / pools) / 10 : 0;

  return (
    <div className="p-10 max-sm:px-6 font-medium">
      <section aria-labelledby="balance-total" className="flex flex-col gap-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="flex flex-col gap-4">
            <h2 id="balance-total" className={sectionLabelClassName}>
              Total balance
            </h2>
            <div
              className="[--max:3rem] xl:[--max:4.5rem] leading-none"
              style={{ fontSize: fitFontSize(totalChars, "var(--max)") }}
            >
              <ZecValue zat={totalBalance} />
            </div>
          </div>
          <div className="flex gap-3 max-sm:w-full">
            <ActionButton
              href="/send"
              size="sm"
              className={quickActionClassName}
              backgroundColor="black"
              textColor="surface"
              icon={<ArrowUpIcon aria-hidden="true" className="size-5" />}
            >
              Send
            </ActionButton>
            <ActionButton
              href="/receive"
              size="sm"
              className={quickActionClassName}
              outlineColor="black"
              icon={<ArrowDownIcon aria-hidden="true" className="size-5" />}
            >
              Receive
            </ActionButton>
          </div>
        </div>

        <div className="flex flex-col gap-8">
          {/* The numbers below say the same; the bar only shows the split at a glance. */}
          <div
            aria-hidden="true"
            className="h-1 flex rounded-full overflow-hidden bg-black/10 dark:bg-black/25"
          >
            <div
              className="bg-gold transition-[width] duration-500 ease-out"
              style={{ width: `${shieldedShare}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-x-20 gap-y-6">
            <PoolBalance
              label="Shielded"
              zat={shieldedBalance}
              dotClassName="bg-gold"
              action={
                transparentOnly
                  ? undefined
                  : { href: "/unshield", label: "Unshield" }
              }
              unavailable={
                transparentOnly
                  ? "This account's keys are transparent-only: you might have shielded funds, but they can't be synced here."
                  : undefined
              }
            />
            <PoolBalance
              label="Transparent"
              zat={transparentBalance}
              dotClassName="bg-black/10 dark:bg-black/25"
              action={
                transparentOnly
                  ? undefined
                  : { href: "/shield", label: "Shield" }
              }
            />
          </div>
        </div>
      </section>
    </div>
  );
}

function PoolBalance({
  label,
  zat,
  dotClassName,
  action,
  unavailable,
}: {
  label: string;
  zat: bigint;
  dotClassName: string;
  action?: { href: string; label: string };
  /** Why the balance can't be read: shown in place of it, as "N/A". */
  unavailable?: string;
}) {
  return (
    <div>
      <h3 className="flex items-center gap-2 text-xs text-gray-600">
        <span
          aria-hidden="true"
          className={twMerge("size-2 rounded-full", dotClassName)}
        />
        {label}
      </h3>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        {unavailable ? (
          <Tooltip
            content={unavailable}
            className="z-10 w-72 px-3 py-2 font-normal"
          >
            <span className="text-xl xl:text-2xl text-gray-600">N/A</span>
          </Tooltip>
        ) : (
          <ZecValue zat={zat} className="text-xl xl:text-2xl" />
        )}
        {!unavailable && action && zat > 0n && (
          <ActionButton href={action.href} size="xs" outlineColor="black">
            {action.label}
          </ActionButton>
        )}
      </div>
    </div>
  );
}
