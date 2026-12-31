"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ActivityCreate,
  ActivityUpdate,
  CategoryCreate,
  CategoryUpdate,
  GoalSave,
  LogCreate,
  LogRestore,
  LogUpdate,
  OrderUpdate,
  PrivacyUpdate,
  ReminderSave,
} from "@/lib/tracking/schemas";

export class ApiError extends Error {
  /** 0 means the request got no answer; it is safe to repeat with the same ids. */
  constructor(
    readonly status: number,
    message: string,
    readonly data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ApiError(0, "No connection. Try again.");
  }
  // A full load drops any personal data held in memory.
  if (response.status === 401) window.location.replace("/sign-in");
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, data?.error ?? "Something went wrong", data ?? undefined);
  return data as T;
}

/** Every tracking write. Ordinary log changes go through the outbox (client/sync.ts) first. */
export type Mutation =
  | { type: "log.create"; body: LogCreate }
  | { type: "log.update"; id: string; body: LogUpdate }
  | { type: "log.delete"; id: string; mutationId: string }
  | { type: "log.restore"; id: string; body: LogRestore }
  | { type: "category.create"; body: CategoryCreate }
  | { type: "category.update"; id: string; body: CategoryUpdate }
  | { type: "activity.create"; body: ActivityCreate }
  | { type: "activity.update"; id: string; body: ActivityUpdate }
  | { type: "order"; body: OrderUpdate }
  | { type: "goal.save"; id: string; body: GoalSave }
  | { type: "goal.delete"; id: string }
  | { type: "privacy.update"; body: PrivacyUpdate }
  | { type: "reminder.save"; id: string; body: ReminderSave }
  | { type: "reminder.delete"; id: string };

/** Fired after a change to what exists or who may see it. */
export const CHANGED_EVENT = "rhythm:changed";

export async function sendMutation<T = unknown>(mutation: Mutation): Promise<T> {
  const result = await request<T>(mutation);
  if (!mutation.type.startsWith("log.")) window.dispatchEvent(new Event(CHANGED_EVENT));
  return result;
}

function request<T>(mutation: Mutation): Promise<T> {
  switch (mutation.type) {
    case "log.create":
      return api("/api/logs", "POST", mutation.body);
    case "log.update":
      return api(`/api/logs/${mutation.id}`, "PATCH", mutation.body);
    case "log.delete":
      return api(`/api/logs/${mutation.id}?mutation=${mutation.mutationId}`, "DELETE");
    case "log.restore":
      return api(`/api/logs/${mutation.id}/restore`, "POST", mutation.body);
    case "category.create":
      return api("/api/categories", "POST", mutation.body);
    case "category.update":
      return api(`/api/categories/${mutation.id}`, "PATCH", mutation.body);
    case "activity.create":
      return api("/api/activities", "POST", mutation.body);
    case "activity.update":
      return api(`/api/activities/${mutation.id}`, "PATCH", mutation.body);
    case "goal.save":
      return api(`/api/goals/${mutation.id}`, "PUT", mutation.body);
    case "goal.delete":
      return api(`/api/goals/${mutation.id}`, "DELETE");
    case "reminder.save":
      return api(`/api/reminders/${mutation.id}`, "PUT", mutation.body);
    case "reminder.delete":
      return api(`/api/reminders/${mutation.id}`, "DELETE");
    case "order":
      return api("/api/order", "PUT", mutation.body);
    case "privacy.update":
      return api("/api/private", "PATCH", mutation.body);
  }
}

/** Fetch into memory only. Older responses never overwrite newer state. */
export function useResource<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const next = await api<T>(path);
      if (request !== latest.current) return;
      setData(next);
      setError("");
    } catch (e) {
      if (request !== latest.current) return;
      // Gone or locked: drop what is on screen.
      if (e instanceof ApiError && [401, 403, 404].includes(e.status)) setData(null);
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, [path]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading on mount
    void reload();
    const onVisible = () => document.visibilityState === "visible" && void reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  return { data, error, reload, setData };
}
