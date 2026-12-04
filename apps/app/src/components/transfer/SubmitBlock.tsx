import type { ReactNode } from "react";
import type { StageEntry } from "../../hooks/useSubmitStage";
import { ActionButton } from "../ui/ActionButton";
import type { Color } from "../ui/types";
import { submitButtonClassName } from "../ui/utils";
import {
  type Confirming,
  CONFIRMING_ID,
  ConfirmingNotice,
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
  confirming,
  children,
}: {
  label: string;
  pending: boolean;
  pendingLabel: string;
  color?: Extract<Color, "gold-button" | "black">;
  stages: StageEntry[];
  error?: string;
  confirming?: Confirming;
  children?: ReactNode;
}) {
  const notice = !pending && confirming?.notice;
  return (
    <div>
      <ActionButton
        size="md"
        className={submitButtonClassName}
        backgroundColor={color}
        textColor={color === "black" ? "white" : undefined}
        disabled={pending}
        aria-describedby={notice ? CONFIRMING_ID : undefined}
      >
        {pending ? pendingLabel : label}
      </ActionButton>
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
