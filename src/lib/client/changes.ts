"use client";

import { useEffect, useRef } from "react";
import { CHANGED_EVENT } from "@/lib/client/api";
import { onSynced } from "@/lib/client/sync";

/** Call `reload` when a queued log change reaches the server or settings and activities change. */
export function useDataChanges(reload: () => void) {
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  useEffect(() => {
    const run = () => latest.current();
    const stop = onSynced(run);
    window.addEventListener(CHANGED_EVENT, run);
    return () => {
      stop();
      window.removeEventListener(CHANGED_EVENT, run);
    };
  }, []);
}
