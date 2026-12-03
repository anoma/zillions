import { Link } from "@tanstack/react-router";
import { twMerge } from "tailwind-merge";
import { textButtonClassName } from "../ui/utils";

/** Only Ironwood votes: say so, and point Orchard funds the way there. */
export function NoWeight({ orchard }: { orchard: bigint }) {
  return (
    <div className="px-5 py-4 rounded-2xl bg-gold/15 text-sm">
      <p className="font-medium">No ZEC to vote with</p>
      <p className="mt-1 text-gray-700">
        Votes count the ZEC this account held in Ironwood at the poll's snapshot
        block, and it held none.
        {orchard > 0n &&
          " Your Orchard funds count in later polls once moved to Ironwood."}
      </p>
      {orchard > 0n && (
        <Link
          to="/migrate"
          className={twMerge(
            textButtonClassName,
            "mt-2 inline-block font-medium",
          )}
        >
          Move to Ironwood
        </Link>
      )}
    </div>
  );
}
