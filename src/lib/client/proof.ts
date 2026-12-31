"use client";

import { startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { api } from "@/lib/client/api";

/** A masked prompt; window.prompt would show the password on screen. */
function askSecret(pin: boolean): Promise<string> {
  const field = pin
    ? 'type="password" inputmode="numeric" maxlength="4" autocomplete="off"'
    : 'type="password" autocomplete="current-password"';
  const dialog = document.createElement("dialog");
  dialog.className = "m-auto w-[min(20rem,90vw)] rounded-2xl border bg-background p-4 text-foreground backdrop:bg-black/50";
  dialog.innerHTML = `<form method="dialog" class="flex flex-col gap-3">
    <label class="flex flex-col gap-2 text-sm font-medium">${pin ? "PIN" : "Password"}
      <input ${field} class="min-h-12 rounded-xl border bg-transparent px-3 text-base" />
    </label>
    <button value="ok" class="min-h-12 rounded-xl bg-foreground text-background">Confirm</button>
    <button value="" formnovalidate class="min-h-12">Cancel</button>
  </form>`;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve, reject) => {
    dialog.addEventListener("close", () => {
      const value = dialog.querySelector("input")!.value;
      dialog.remove();
      if (dialog.returnValue === "ok") resolve(value);
      else reject(new Error("Cancelled"));
    });
  });
}

/** Ask the owner to confirm, by PIN or password where the server has one, else by passkey. */
export async function ownerProof(url: "/api/private" | "/api/data") {
  const options = await api<PublicKeyCredentialRequestOptionsJSON | { password: true; pin: boolean }>(url, "POST", { action: "options" });
  if ("password" in options) return { password: await askSecret(options.pin) };
  return { response: await startAuthentication({ optionsJSON: options }) };
}
