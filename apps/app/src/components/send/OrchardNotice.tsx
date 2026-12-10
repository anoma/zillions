import { Link } from "@tanstack/react-router";
import { GoInfo } from "react-icons/go";
import { twMerge } from "tailwind-merge";
import { Tooltip } from "../Tooltip";
import { textButtonClassName } from "../ui/utils";

/**
 * Above the Send button when the plan spends Orchard funds (product.md 2.3);
 * `partly` when other funds pay the rest.
 */
export function OrchardNotice({
  canMigrate,
  partly,
}: {
  canMigrate: boolean;
  partly: boolean;
}) {
  return (
    <div className="px-4 py-3 rounded-lg bg-gold/15 text-xs">
      <p className="flex items-center gap-1.5 font-medium">
        {partly
          ? "This payment draws partly on Orchard"
          : "This payment draws on Orchard"}
        <Tooltip
          position="top"
          className="w-64 p-3 font-normal text-left"
          content="The latest network upgrade closed Orchard to new funds. Paying from it moves money out of Orchard, and the amount moved shows on-chain."
        >
          <GoInfo
            aria-hidden="true"
            className="size-3.5 text-black/35 transition-colors hover:text-black/60"
          />
        </Tooltip>
      </p>
      <p className="mt-1 text-gray-700">
        {partly
          ? "The part from Orchard will show on-chain."
          : "Its amount will show on-chain."}
        {canMigrate && " Move your funds to Ironwood first to keep it private."}
      </p>
      {canMigrate && (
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
