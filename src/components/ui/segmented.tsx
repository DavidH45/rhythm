import { cn } from "@/lib/utils";

/** A choice of a few views, shown as one control. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-2xl bg-card p-1 [[data-card]_&]:bg-background">
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className={cn(
            "min-h-11 flex-1 rounded-xl px-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
            key === value ? "bg-primary text-primary-foreground" : "text-muted-foreground",
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
