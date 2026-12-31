"use client"; // Error boundaries must be Client Components

import { Button } from "@/components/ui/button";

/** A screen failed to render. The tab bar stays, and the error itself is never shown. */
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main role="alert" className="mx-auto flex max-w-lg flex-col gap-4 px-4 pt-6">
      <h1 className="text-3xl font-bold">Something went wrong</h1>
      <p className="text-muted-foreground">Check your connection, then try again. Unsent entries are still saved.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </main>
  );
}
