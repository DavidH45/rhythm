// Production configuration rules. Problems name variables, never their values.
import { z } from "zod";

type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

export function configProblems(env: Env): string[] {
  const problems: string[] = [];
  const need = (name: string, ok: (value: string) => boolean, rule: string) => {
    const value = env[name] ?? "";
    if (!value || value.startsWith("replace")) problems.push(`${name} is not set`);
    else if (!ok(value)) problems.push(`${name} ${rule}`);
  };
  const url = z.url().safeParse(env.BETTER_AUTH_URL).success ? new URL(env.BETTER_AUTH_URL!) : null;

  // These three end up inside a connection URL.
  for (const name of ["POSTGRES_USER", "POSTGRES_DB", "POSTGRES_PASSWORD"]) {
    need(name, (v) => /^[A-Za-z0-9._~-]+$/.test(v), "may use only letters, digits and . _ ~ -");
  }
  need("BETTER_AUTH_SECRET", (v) => v.length >= 32, "must be at least 32 characters");
  need(
    "BETTER_AUTH_URL",
    (v) => url?.origin === v && (url.protocol === "https:" || LOCAL_HOSTS.includes(url.hostname)),
    "must be an https origin without a path or trailing slash",
  );
  need(
    "PASSKEY_RP_ID",
    (v) => !url || url.hostname === v || url.hostname.endsWith(`.${v}`),
    "must be the hostname of BETTER_AUTH_URL",
  );
  need("VAPID_PUBLIC_KEY", (v) => /^[A-Za-z0-9_-]{87}$/.test(v), "is not a key from `npm run push:keys`");
  need("VAPID_PRIVATE_KEY", (v) => /^[A-Za-z0-9_-]{43}$/.test(v), "is not a key from `npm run push:keys`");
  need(
    "VAPID_SUBJECT",
    (v) => /^(mailto:[^@\s]+@[^@\s]+|https:\/\/\S+)$/.test(v) && !/@example\.(com|org|net)$/.test(v),
    "must be a real mailto: or https: contact",
  );
  // Optional: passkeys alone need no password.
  if (env.OWNER_PASSWORD && env.OWNER_PASSWORD.length < 12) problems.push("OWNER_PASSWORD must be at least 12 characters");
  if (env.OWNER_PIN && !/^[0-9]{4}$/.test(env.OWNER_PIN)) problems.push("OWNER_PIN must be 4 digits");
  if (env.OWNER_PIN && !env.OWNER_PASSWORD) problems.push("OWNER_PIN needs OWNER_PASSWORD");
  return problems;
}
