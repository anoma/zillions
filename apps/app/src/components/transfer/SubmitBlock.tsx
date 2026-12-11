import type { ReactNode } from "react";
import type { StageEntry } from "../../hooks/useSubmitStage";
import { Tooltip } from "../Tooltip";
import { ActionButton } from "../ui/ActionButton";
import type { Color } from "../ui/types";
import { submitButtonClassName } from "../ui/utils";
import {
  CONFIRMING_ID,
  ConfirmingNotice,
  type Confirming,
} from "./ConfirmingNotice";
import { FormError } from "./FormError";
import { SubmitProgress } from "./SubmitProgress";

/** The submit button, with whatever stands under it: notices, progress, errors. */
export function SubmitBlock({
  label,
  pending,
  pendingLabel,
  color = "gold-button",
  stages,
  error,
  blocked,
  confirming,
  children,
}: {
  label: string;
  pending: boolean;
  pendingLabel: string;
  color?: Extract<Color, "gold-button" | "black">;
  stages: StageEntry[];
  error?: string;
  /** Why the send can't go, beyond pending: the button sits disabled with this as its tooltip. */
  blocked?: string;
  confirming?: Confirming;
  children?: ReactNode;
}) {
  const notice = !pending && confirming?.notice;
  const button = (
    <ActionButton
      size="md"
      className={submitButtonClassName}
      backgroundColor={color}
      textColor={color === "black" ? "white" : undefined}
      disabled={pending || Boolean(blocked)}
      aria-describedby={notice ? CONFIRMING_ID : undefined}
    >
      {pending ? pendingLabel : label}
    </ActionButton>
  );
  return (
    <div>
      {blocked ? (
        <Tooltip content={blocked} className="z-10 w-72 px-3 py-2 font-normal">
          {button}
        </Tooltip>
      ) : (
        button
      )}
      {children}
      <div id={CONFIRMING_ID} role="status">
        {notice && confirming && (
          <ConfirmingNotice {...confirming} notice={notice} />
        )}
      </div>
      {pending && <SubmitProgress stages={stages} />}
      {error && <FormError>{error}</FormError>}
    </div>
  );
}
