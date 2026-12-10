import { ShieldCheckIcon } from "../../icons/ShieldCheckIcon";
import { ShieldSlashIcon } from "../../icons/ShieldSlashIcon";
import { Notice } from "../transfer/Notice";
import { ZecValue } from "../ZecValue";

/** Under the Send button, or a receipt's summary when `past`: how private this transfer is (product.md 2.3). */
export function PrivacyNotice({
  transparentFrom,
  transparentTo,
  shieldedChange = 0n,
  fromOrchard = false,
  past,
}: {
  transparentFrom: boolean;
  transparentTo: boolean;
  shieldedChange?: bigint;
  /** The plan spends Orchard funds, whose amount shows on-chain. */
  fromOrchard?: boolean;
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
            : fromOrchard
              ? "shielded, but its amount is public"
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
