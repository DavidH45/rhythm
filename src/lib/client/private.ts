"use client";

import { api } from "@/lib/client/api";
import { ownerProof } from "@/lib/client/proof";

/** Passkey or password check, then a full reload so every view refetches. */
export async function unlockPrivate(): Promise<void> {
  const proof = await ownerProof("/api/private");
  await api("/api/private", "POST", { action: "password" in proof ? "password" : "verify", ...proof });
  window.location.reload();
}

/** A full navigation discards all client state. */
export async function lockPrivate(): Promise<void> {
  await api("/api/private", "POST", { action: "lock" });
  window.location.replace("/");
}
