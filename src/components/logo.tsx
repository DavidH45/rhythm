import { cn } from "@/lib/utils";

/** The app icon (see scripts/make-icons.mjs), alive: the bars rise, then keep a beat. */
const BARS = [0.34, 0.62, 1, 0.5, 0.74];

export function Logo({ busy, className }: { busy?: boolean; className?: string }) {
  return (
    <div aria-hidden className={cn("relative flex h-24 items-center justify-center gap-2", className)}>
      <div className="logo-glow pointer-events-none absolute size-72 bg-[radial-gradient(closest-side,rgb(139_92_246/0.22),transparent)]" />
      {BARS.map((height, i) => (
        <span key={i} className="logo-rise relative flex w-3 items-center" style={{ height: `${height * 100}%`, animationDelay: `${i * 90}ms` }}>
          <span
            className="logo-beat block h-full w-full rounded-full bg-gradient-to-b from-ring to-primary"
            // A negative delay starts each bar at a different point, so the beat travels.
            style={{ animationDelay: `-${(BARS.length - i) * (busy ? 110 : 320)}ms`, animationDuration: busy ? "0.6s" : "2.4s" }}
          />
        </span>
      ))}
    </div>
  );
}
