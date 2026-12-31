import { z } from "zod";

const schema = z.object({
  BETTER_AUTH_URL: z.url().refine((v) => new URL(v).origin === v, "must be an origin without path or trailing slash"),
  BETTER_AUTH_SECRET: z.string().min(32),
  PASSKEY_RP_ID: z.string().min(1),
});

export function getAuthEnv() {
  const result = schema.safeParse(process.env);
  // Report variable names only, never values.
  if (!result.success) {
    const names = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid or missing environment variables: ${names}`);
  }
  return result.data;
}
