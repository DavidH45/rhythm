"use client";

import { useEffect } from "react";
import { api } from "@/lib/client/api";
import type { PrivacyDto } from "@/lib/tracking/schemas";

/**
 * While private content is unlocked, reload the moment the unlock ends so
 * nothing sensitive stays on screen or in memory. The server enforces expiry
 * on its own; this only cleans up the client.
 */
export function PrivacyGuard() {
  useEffect(() => {
    let unlocked = false;
    let inactivity = false;
    let deadline = 0;
    let lastTouch = Date.now();
    let timer: number | undefined;

    const relock = () => window.location.reload();
    function apply(status: PrivacyDto) {
      if (unlocked && !status.unlocked) return relock();
      unlocked = status.unlocked;
      inactivity = !!status.inactivityLockMinutes;
      window.clearTimeout(timer);
      if (status.remainingMs === null) return;
      deadline = Date.now() + status.remainingMs;
      timer = window.setTimeout(relock, status.remainingMs);
    }
    const check = () =>
      api<PrivacyDto>("/api/private").then(apply, () => {
        if (unlocked && Date.now() >= deadline) relock();
      });

    function onInput() {
      if (!unlocked || !inactivity || Date.now() - lastTouch < 10_000) return;
      lastTouch = Date.now();
      void api<PrivacyDto>("/api/private", "POST", { action: "touch" }).then(apply, () => {});
    }
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (unlocked && Date.now() >= deadline) relock();
      else void check();
    };
    const onPageShow = (event: PageTransitionEvent) => event.persisted && relock();

    void check();
    window.addEventListener("pointerdown", onInput);
    window.addEventListener("keydown", onInput);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", onInput);
      window.removeEventListener("keydown", onInput);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
