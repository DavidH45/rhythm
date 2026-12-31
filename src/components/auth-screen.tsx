import type { ReactNode } from "react";

export function AuthScreen({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6 py-[max(2rem,env(safe-area-inset-top))]">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="text-muted-foreground">{hint}</p>
      {children}
    </main>
  );
}
