"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

const UNDO_MS = 6000;

export type Toast = { text: string; action?: { label: string; run: () => void } };

/** A short message above the tab bar, with one optional action such as Undo. */
export function useToast() {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = useCallback((next: Toast | null, ms = UNDO_MS) => {
    window.clearTimeout(timer.current);
    setToast(next);
    if (next) timer.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  const element = (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(9.5rem+env(safe-area-inset-bottom))] z-20 flex justify-center px-4"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-border bg-elevated px-4 py-2 shadow-lg"
          >
            <span className="min-w-0 text-sm">{toast.text}</span>
            {toast.action && (
              <button type="button" className="min-h-11 shrink-0 px-3 font-semibold text-ring" onClick={toast.action.run}>
                {toast.action.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return { show, toast: element };
}
