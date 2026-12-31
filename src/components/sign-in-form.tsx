"use client";

import { Fingerprint } from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { PIN_LENGTH, PinPad } from "@/components/pin-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/client/api";
import { authClient } from "@/lib/auth-client";
import { clearSnapshot } from "@/lib/client/sync";
import { cn } from "@/lib/utils";

export function SignInForm({ withPassword, withPin }: { withPassword: boolean; withPin: boolean }) {
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  // The password is only checked together with the PIN, so this step reveals nothing.
  const [onPinStep, setOnPinStep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Signed out, expired or revoked: drop cached data. Unsent changes wait for sign-in.
  useEffect(() => void clearSnapshot().catch(() => {}), []);

  async function signIn(pin = "") {
    setBusy(true);
    setError("");
    try {
      if (withPassword) await api("/api/auth/sign-in/password", "POST", { password, pin });
      else {
        const result = await authClient.signIn.passkey();
        if (result?.error) throw new Error();
      }
      return window.location.replace("/");
    } catch (e) {
      const limited = e instanceof ApiError && e.status === 429;
      const wrong = withPin ? "Wrong password or PIN." : "Sign-in did not complete. Try again.";
      setError(limited ? "Too many tries. Wait a minute." : wrong);
      setPin("");
      setBusy(false);
    }
  }

  function enterPin(next: string) {
    setPin(next);
    setError("");
    if (next.length === PIN_LENGTH) void signIn(next);
  }

  function backToPassword() {
    setOnPinStep(false);
    setPassword("");
    setPin("");
    setError("");
  }

  // The keypad comes in from the right and leaves the same way; the password form mirrors it.
  const side = onPinStep ? 48 : -48;

  return (
    <MotionConfig reducedMotion="user">
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-5 px-6 py-[max(2rem,env(safe-area-inset-top))]">
        {/* Stays put across both steps and glides to its new height. */}
        <motion.div layout="position" transition={{ type: "spring", duration: 0.55, bounce: 0.15 }}>
          <Logo busy={busy} />
        </motion.div>
        <div className="rise -mx-4 overflow-x-clip px-4" style={{ animationDelay: "0.35s" }}>
          <AnimatePresence mode="wait" initial={false} custom={side}>
            <motion.div
              key={onPinStep ? "pin" : "password"}
              custom={side}
              variants={{
                away: (x: number) => ({ opacity: 0, x }),
                here: { opacity: 1, x: 0 },
                gone: (x: number) => ({ opacity: 0, x: -x }),
              }}
              initial="away"
              animate="here"
              exit="gone"
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              className="flex flex-col gap-4"
            >
              {onPinStep ? (
                <>
                  <div className="text-center">
                    <h1 className="text-2xl font-bold tracking-tight">{busy ? "Signing in…" : "Enter PIN"}</h1>
                    <p role="alert" className={cn("min-h-5 pt-1 text-sm", error ? "text-red-400" : "text-muted-foreground")}>
                      {error || "Your 4-digit code"}
                    </p>
                  </div>
                  <div className="mx-auto w-full max-w-72">
                    <PinPad value={pin} onChange={enterPin} disabled={busy} wrong={!!error} onBack={backToPassword} />
                  </div>
                </>
              ) : (
                <>
                  <div className="text-center">
                    <h1 className="text-4xl font-bold tracking-tight">Rhythm</h1>
                    <p className="pt-1 text-muted-foreground">
                      {withPassword ? "Sign in with your password." : "Sign in with your passkey."}
                    </p>
                  </div>
                  <form
                    className="flex flex-col gap-3 pt-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!withPin) return void signIn();
                      setError("");
                      setOnPinStep(true);
                    }}
                  >
                    {withPassword && (
                      <>
                        <label htmlFor="password" className="sr-only">
                          Password
                        </label>
                        <Input
                          id="password"
                          type="password"
                          placeholder="Password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          autoComplete="current-password"
                        />
                      </>
                    )}
                    <Button size="lg" type="submit" disabled={busy}>
                      {!withPassword && <Fingerprint aria-hidden className="size-5" />}
                      {busy ? "Signing in…" : withPin ? "Continue" : "Sign in"}
                    </Button>
                  </form>
                  <p role="alert" className="min-h-5 text-center text-sm text-red-400">
                    {error}
                  </p>
                  {!withPassword && (
                    <Link href="/enroll" className="inline-flex min-h-11 items-center justify-center text-sm text-muted-foreground underline">
                      Set up with an enrollment code
                    </Link>
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </MotionConfig>
  );
}
