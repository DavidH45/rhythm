"use client";

import { ChevronLeft, Delete } from "lucide-react";
import { useEffect } from "react";
import { cn } from "@/lib/utils";

export const PIN_LENGTH = 4;

const key =
  "mx-auto flex size-[4.75rem] touch-manipulation select-none items-center justify-center rounded-full text-[1.75rem] font-light transition duration-300 focus-visible:outline-2 focus-visible:outline-ring active:scale-90 active:duration-0 disabled:opacity-40";
const iconKey = "text-muted-foreground active:bg-elevated";
// Pressed keys fill with the accent and fade back.
const digitKey =
  "border border-white/5 bg-card active:border-primary/40 active:bg-primary/25";

/** Dots and a number pad. A hardware keyboard works too. */
export function PinPad({
  value,
  onChange,
  disabled,
  wrong,
  onBack,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Shakes the dots. */
  wrong?: boolean;
  onBack: () => void;
}) {
  const add = (digit: string) => value.length < PIN_LENGTH && onChange(value + digit);
  const remove = () => onChange(value.slice(0, -1));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (disabled) return;
      if (/^[0-9]$/.test(event.key)) add(event.key);
      else if (event.key === "Backspace") remove();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col items-center gap-9">
      <div role="status" aria-label={`${value.length} of ${PIN_LENGTH} digits entered`} className={cn("flex gap-6", wrong && "shake")}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span
            key={i}
            className={cn(
              "size-3.5 rounded-full border transition duration-200",
              i < value.length
                ? "scale-110 border-ring bg-ring"
                : wrong
                  ? "border-red-400"
                  : "border-muted-foreground/50",
            )}
          />
        ))}
      </div>
      <div className="grid w-full grid-cols-3 gap-y-4">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0"].map((digit) =>
          digit ? (
            <button key={digit} type="button" className={cn(key, digitKey)} disabled={disabled} onClick={() => add(digit)}>
              {digit}
            </button>
          ) : (
            <button key="back" type="button" aria-label="Back to password" className={cn(key, iconKey)} disabled={disabled} onClick={onBack}>
              <ChevronLeft aria-hidden className="size-7" />
            </button>
          ),
        )}
        <button type="button" aria-label="Delete digit" className={cn(key, iconKey, "disabled:opacity-0")} disabled={disabled || !value} onClick={remove}>
          <Delete aria-hidden className="size-6" />
        </button>
      </div>
    </div>
  );
}
