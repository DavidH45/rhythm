/** The app's origin. Outside production, `npm run dev` also lists this PC's network addresses. */
export function appOrigins(): string[] {
  const extra = process.env.NODE_ENV === "production" ? "" : (process.env.DEV_ORIGINS ?? "");
  return [new URL(process.env.BETTER_AUTH_URL!).origin, ...extra.split(",").filter(Boolean)];
}
