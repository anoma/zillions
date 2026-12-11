import {
  readyIn,
  useReadyIn,
  type useConfirming,
} from "../../hooks/useConfirming";
import { ZecValue } from "../ZecValue";

export const CONFIRMING_ID = "submit-confirming";

export type Confirming = ReturnType<typeof useConfirming> & {
  waiting: bigint;
  verb: string;
};

/** Why the submit waits on confirming funds, counting down, then that it can go. */
export function ConfirmingNotice({
  notice,
  waiting,
  verb,
}: Confirming & { notice: "waiting" | "ready" }) {
  const ms = useReadyIn();
  return (
    <div className="mt-4 px-4 py-3 rounded-lg bg-gold/15 text-sm text-center motion-safe:animate-fade-in">
      {notice === "ready" ? (
        `Your funds have confirmed. You can ${verb} now.`
      ) : (
        <>
          <ZecValue zat={waiting} /> of your balance is still processing.{" "}
          {/* Read out once a minute, not every second. */}
          <span
            aria-hidden="true"
            className={ms === undefined ? undefined : "whitespace-nowrap"}
          >
            {readyIn(ms)}
          </span>
          <span className="sr-only">{readyIn(ms, true)}</span>
        </>
      )}
    </div>
  );
}
