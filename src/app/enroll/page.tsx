"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthScreen } from "@/components/auth-screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

export default function EnrollPage() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function enroll() {
    setBusy(true);
    setError("");
    const result = await authClient.passkey
      .addPasskey({ context: code.trim(), createSession: true })
      .catch(() => null);
    if (result && !result.error) return window.location.replace("/");
    setError("Setup did not complete. Check the code, or issue a new one with owner:setup.");
    setBusy(false);
  }

  return (
    <AuthScreen title="Set up Rhythm" hint="Run “npm run owner:setup” on your server, then enter the code.">
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void enroll();
        }}
      >
        <label htmlFor="code" className="text-sm font-medium">
          Enrollment code
        </label>
        <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} required autoComplete="off" autoCapitalize="characters" autoCorrect="off" />
        <Button size="lg" type="submit" disabled={busy}>
          Create passkey
        </Button>
      </form>
      <p role="alert" className="text-sm text-muted-foreground">
        {error}
      </p>
      <Link href="/sign-in" className="inline-flex min-h-11 items-center justify-center text-sm text-muted-foreground underline">
        Back to sign in
      </Link>
    </AuthScreen>
  );
}
