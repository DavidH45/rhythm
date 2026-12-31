import { SignInForm } from "@/components/sign-in-form";
import { passwordEnabled, pinEnabled } from "@/lib/password";

// Read the setting per request, not when the image is built.
export const dynamic = "force-dynamic";

export default function SignInPage() {
  return <SignInForm withPassword={passwordEnabled()} withPin={pinEnabled()} />;
}
