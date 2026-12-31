"use client";

import { newId } from "@/lib/id";
import { useEffect, useRef, useState } from "react";
import { ApiError, sendMutation } from "@/lib/client/api";
import { onSynced, queueCreate, removeLog, syncNow, useOutbox } from "@/lib/client/sync";
import type { PendingLog } from "@/lib/tracking/format";
import { pendingCreates } from "@/lib/tracking/outbox";
import type { ActivityDto, LogCreate } from "@/lib/tracking/schemas";
import { useToast } from "./use-toast";

export type LogExtras = Omit<LogCreate, "id" | "activityId">;
/** `ordinary` activities may be kept on the device and so can be logged offline. */
export type Loggable = ActivityDto & { ordinary: boolean };

export const needsValue = (activity: ActivityDto) => activity.trackingType !== "EVENT" && activity.defaultValue === null;

const reason = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/**
 * One-tap logging with timed Undo. Ordinary logs are saved to the outbox and
 * synced; anything private is sent directly and never stored on the device.
 * `onSaved` must fold a saved log into server state and refetch.
 */
export function useLogger(onSaved: (log: PendingLog | null) => void) {
  const [sending, setSending] = useState<PendingLog[]>([]);
  const queued = useOutbox();
  const { show, toast } = useToast();
  const saved = useRef(onSaved);
  useEffect(() => {
    saved.current = onSaved;
  });
  useEffect(
    () => onSynced((entry) => saved.current(entry.op === "create" ? pendingCreates([entry])[0] : null)),
    [],
  );
  const drop = (id: string) => setSending((list) => list.filter((p) => p.id !== id));

  function logged(activity: ActivityDto, body: LogCreate, undo: () => void) {
    show({ text: `✓ ${activity.name} logged at ${clock(body.occurredAt!)}`, action: { label: "Undo", run: undo } });
  }

  async function queue(activity: ActivityDto, body: LogCreate) {
    try {
      await queueCreate(body);
    } catch {
      // No device storage (some private browsing modes): send it directly.
      return send(activity, body);
    }
    logged(activity, body, () => {
      void removeLog({ id: body.id, activityId: activity.id }).then(() => {
        show({ text: `${activity.name} removed` }, 2500);
        void syncNow();
      });
    });
    void syncNow();
  }

  function send(activity: ActivityDto, body: LogCreate) {
    const entry: PendingLog = {
      id: body.id,
      activityId: body.activityId,
      occurredAt: body.occurredAt!,
      amount: body.durationSeconds ?? body.value ?? null,
    };
    let undone = false;
    const deletion = newId();
    setSending((list) => [...list, entry]);

    const sent = sendMutation({ type: "log.create", body }).then(
      () => {
        if (undone) return true;
        drop(body.id);
        saved.current(entry);
        return true;
      },
      (error: unknown) => {
        drop(body.id);
        saved.current(null);
        if (undone) return false;
        // The same id makes a retry safe even if the first attempt arrived.
        const retry = error instanceof ApiError && (error.status === 0 || error.status >= 500);
        const why = error instanceof ApiError && error.status === 0 ? "Private entries need a connection." : reason(error);
        show(
          {
            text: `${activity.name} not logged. ${why}`,
            action: retry ? { label: "Retry", run: () => send(activity, body) } : undefined,
          },
          10_000,
        );
        return false;
      },
    );

    async function undo() {
      undone = true;
      drop(body.id);
      show({ text: "Undoing…" });
      // Delete even if the tap seemed to fail: only the reply may have been lost.
      const arrived = await sent;
      try {
        await sendMutation({ type: "log.delete", id: body.id, mutationId: deletion });
        show({ text: `${activity.name} removed` }, 2500);
      } catch (error) {
        if (!arrived && error instanceof ApiError && error.status === 404) return show(null);
        show({ text: `Undo failed. ${reason(error)}`, action: { label: "Retry", run: () => void undo() } }, 10_000);
      }
      saved.current(null);
    }

    logged(activity, body, () => void undo());
  }

  /** One intentional action, one new id. */
  function log(activity: Loggable, extras: LogExtras = {}) {
    navigator.vibrate?.(15);
    const body: LogCreate = {
      occurredAt: new Date().toISOString(),
      ...extras,
      id: newId(),
      activityId: activity.id,
    };
    // Fix the amount now, so a later change of default cannot alter a queued log.
    const amount = activity.defaultValue ?? undefined;
    if (activity.trackingType === "DURATION") body.durationSeconds ??= amount;
    else if (activity.trackingType !== "EVENT") body.value ??= amount;

    if (activity.ordinary && !body.privateDetails) void queue(activity, body);
    else send(activity, body);
  }

  return { pending: [...pendingCreates(queued), ...sending], log, toast };
}
