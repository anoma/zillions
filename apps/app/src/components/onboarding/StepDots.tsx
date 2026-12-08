import { twMerge } from "tailwind-merge";

export function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <div
      role="img"
      aria-label={`Step ${step} of ${total}`}
      className="flex gap-1.5"
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={twMerge(
            "size-3 rounded-full",
            i < step ? "bg-gold" : "bg-gold/35",
          )}
        />
      ))}
    </div>
  );
}
