import { ShieldCheckIcon } from "../../icons/ShieldCheckIcon";
import { ShieldSlashIcon } from "../../icons/ShieldSlashIcon";
import { Notice } from "../transfer/Notice";
import { ZecValue } from "../ZecValue";

/** Under the Send button, or a receipt's summary when `past`: how private this transfer is (product.md 2.3). */
export function PrivacyNotice({
  transparentFrom,
  transparentTo,
  shieldedChange = 0n,
  fromOrchard,
  past,
}: {
  transparentFrom: boolean;
  transparentTo: boolean;
  shieldedChange?: bigint;
  /** How much of the plan Orchard pays (`spendsOrchard`): what leaves Orchard shows on-chain. */
  fromOrchard?: "all" | "some";
  past?: boolean;
}) {
  const transparent = transparentFrom || transparentTo;
  const verb = past ? "was" : "is";
  return (
    <>
      <Notice
        className="mt-3.5 gap-1.5 text-[10px] tracking-[0.015em] text-black/80"
        icon={
          transparent || fromOrchard ? (
            <ShieldSlashIcon aria-hidden="true" className="size-4.5" />
          ) : (
            <ShieldCheckIcon
              aria-hidden="true"
              className="size-4.5 text-gold"
            />
          )
        }
      >
        This transfer {verb}{" "}
        {transparentFrom && transparentTo
          ? "transparent"
          : transparent
            ? "partly shielded"
            : fromOrchard === "all"
              ? "shielded, but its amount is public"
              : fromOrchard === "some"
                ? "shielded, but the part from Orchard is public"
                : "shielded"}
      </Notice>
      {shieldedChange > 0n && (
        <p className="mt-1 text-xs text-center text-gray-600">
          <ZecValue zat={shieldedChange} /> also moves from your transparent to
          your shielded balance, so the amount you send stays private.
        </p>
      )}
    </>
  );
}
