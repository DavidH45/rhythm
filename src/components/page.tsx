import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="page-fade mx-auto flex max-w-lg flex-col gap-4 px-4 pt-6">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {children}
    </main>
  );
}

export function EmptyState({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-10 text-center">
      <Icon aria-hidden className="size-10 text-muted-foreground" />
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-muted-foreground">{hint}</p>
    </Card>
  );
}
