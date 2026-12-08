import type { StageEntry } from "../../hooks/useSubmitStage";
import { SpinnerIcon } from "../../icons/SpinnerIcon";

export function SubmitProgress({ stages }: { stages: StageEntry[] }) {
  const current = stages.at(-1)?.stage;
  if (!current) return null;
  const approving = current === "building" || current === "approval";
  return (
    <div className="mt-4 text-center" role="status">
      <p className="flex items-center justify-center gap-2 text-sm font-medium">
        <SpinnerIcon className="size-4 text-gold" />
        {approving ? "Approve in your Keychain" : "Processing your transaction"}
      </p>
      {!approving && (
        <p className="mt-1 text-xs text-gray-500">
          Keep this page open until it's done.
        </p>
      )}
    </div>
  );
}
