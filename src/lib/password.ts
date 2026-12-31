// Server only. Optional single-owner password, for where passkeys cannot work,
// with an optional PIN asked alongside it at sign-in.
// Unset (the default in production) means passkeys only.
import { createHash, timingSafeEqual } from "node:crypto";
import { allow } from "@/lib/server/rate-limit";

export const passwordEnabled = () => !!process.env.OWNER_PASSWORD;
export const pinEnabled = () => passwordEnabled() && !!process.env.OWNER_PIN;

const digest = (value: string) => createHash("sha256").update(value).digest();

const same = (value: string, secret: string) => timingSafeEqual(digest(value), digest(secret));

/** "limited" after too many tries in a minute, so neither secret can be guessed quickly. */
function attempt(matches: () => boolean): "ok" | "wrong" | "limited" {
  if (!passwordEnabled()) return "wrong";
  if (!allow("password", 10)) return "limited";
  return matches() ? "ok" : "wrong";
}

/** Confirms an owner who is already signed in: the PIN where one is set, else the password. */
export const checkConfirm = (value: string) =>
  attempt(() => same(value, pinEnabled() ? process.env.OWNER_PIN! : process.env.OWNER_PASSWORD!));

/** Both must match, and a failure never says which one did not. */
export const checkSignIn = (password: string, pin: string) =>
  attempt(() => {
    const passwordOk = same(password, process.env.OWNER_PASSWORD!);
    const pinOk = !pinEnabled() || same(pin, process.env.OWNER_PIN!);
    return passwordOk && pinOk;
  });
