import Link from "next/link";
import { AuthScreen } from "@/components/auth-screen";

export default function NotFound() {
  return (
    <AuthScreen title="Not found" hint="There is nothing at this address.">
      <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-elevated px-6">
        Go to Home
      </Link>
    </AuthScreen>
  );
}
