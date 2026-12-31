// Shared by Route Handlers and the client. Keep free of server imports.
import { z } from "zod";

export const TRACKING_TYPES = ["EVENT", "COUNTER", "DURATION", "RATING"] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];

export const MAX_AMOUNT = 999_999_999;
export const MAX_DURATION_SECONDS = 7 * 24 * 60 * 60;

const id = z.uuid();
const name = z.string().trim().min(1).max(60);
const icon = z.string().trim().min(1).max(16);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const categoryCreate = z.strictObject({
  id: id.optional(),
  name,
  icon,
  color,
  isPrivate: z.boolean().optional(),
});
export const categoryUpdate = categoryCreate.omit({ id: true }).partial().extend({ isArchived: z.boolean().optional() });

const activityFields = {
  categoryId: id,
  name,
  icon,
  color,
  trackingType: z.enum(TRACKING_TYPES),
  unit: z.string().trim().max(20).nullable().optional(),
  defaultValue: z.number().nullable().optional(),
  isPrivate: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
};
export const activityCreate = z.strictObject({ id: id.optional(), ...activityFields });
export const activityUpdate = z.strictObject(activityFields).partial().extend({ isArchived: z.boolean().optional() });

export const privateDetails = z.strictObject({
  mood: z.string().trim().max(100).optional(),
  protection: z.string().trim().max(100).optional(),
  note: z.string().trim().max(2000).optional(),
});

export const logCreate = z.strictObject({
  /** Chosen by the client: a retry repeats it, a second tap makes a new one. */
  id,
  activityId: id,
  occurredAt: z.iso.datetime({ offset: true }).optional(),
  value: z.number().optional(),
  durationSeconds: z.number().optional(),
  notes: z.string().trim().max(2000).optional(),
  privateDetails: privateDetails.optional(),
});

/** An edit applies only to the version it was made from. Omitted fields stay. */
export const logUpdate = z.strictObject({
  mutationId: id,
  baseVersion: z.int().min(1),
  occurredAt: z.iso.datetime({ offset: true }).optional(),
  value: z.number().optional(),
  durationSeconds: z.number().optional(),
  /** An empty string clears the notes. */
  notes: z.string().trim().max(2000).optional(),
  privateDetails: privateDetails.optional(),
});

/** Undo one deletion, named by the mutation that made it. */
export const logRestore = z.strictObject({ mutationId: id, deletionId: id });

export const historyQuery = z.strictObject({
  activityId: id.optional(),
  categoryId: id.optional(),
  q: z.string().trim().max(100).optional(),
  day: z.iso.date().optional(),
  cursor: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export const calendarQuery = historyQuery
  .pick({ activityId: true, categoryId: true, q: true })
  .extend({ month: z.string().regex(/^(19[7-9]\d|2\d{3})-(0[1-9]|1[0-2])$/) });

export const GOAL_PERIODS = ["DAILY", "WEEKLY", "MONTHLY", "INTERVAL"] as const;
export type GoalPeriod = (typeof GOAL_PERIODS)[number];
export const MAX_INTERVAL_DAYS = 365;

/** The goal for one activity. Units depend on its tracking type (see goalError). */
export const goalSave = z.strictObject({
  period: z.enum(GOAL_PERIODS),
  target: z.number().optional(),
  intervalDays: z.int().min(1).max(MAX_INTERVAL_DAYS).optional(),
  enabled: z.boolean(),
});

/** Why a goal does not fit this tracking type, or null if it does. */
export function goalError(type: TrackingType, goal: z.input<typeof goalSave>): string | null {
  const { period, target, intervalDays } = goal;
  if (period === "INTERVAL") {
    if (target !== undefined) return "An interval goal has no target";
    return intervalDays === undefined ? "Enter the number of days" : null;
  }
  if (intervalDays !== undefined) return "Only interval goals take a number of days";
  if (target === undefined || !Number.isFinite(target)) return "Enter a target";
  const days = period === "DAILY" ? 1 : period === "WEEKLY" ? 7 : 31;
  if (type === "DURATION") {
    return Number.isInteger(target) && target >= 1 && target <= days * 86_400 ? null : "The target does not fit in the period";
  }
  if (type === "COUNTER") return valueError(type, target);
  return Number.isInteger(target) && target >= 1 && target <= 1000 ? null : "Target a whole number of times, 1 to 1000";
}

export const orderUpdate = z.strictObject({
  kind: z.enum(["activities", "categories"]),
  ids: z.array(id).min(1).max(500),
});

export const privacyUpdate = z.strictObject({
  discreetMode: z.boolean().optional(),
  excludePrivateFromStats: z.boolean().optional(),
  inactivityLockMinutes: z.union([z.literal(1), z.literal(2), z.literal(5)]).nullable().optional(),
});

/** Why a numeric value cannot be used for this tracking type, or null if it can. */
export function valueError(type: TrackingType, value: number): string | null {
  if (!Number.isFinite(value)) return "Enter a number";
  if (type === "EVENT") return "Events do not take a value";
  if (type === "RATING") return Number.isInteger(value) && value >= 1 && value <= 10 ? null : "Rate from 1 to 10";
  if (type === "DURATION") {
    return Number.isInteger(value) && value >= 1 && value <= MAX_DURATION_SECONDS
      ? null
      : "Duration must be 1 second to 7 days";
  }
  return value >= 0.001 && value <= MAX_AMOUNT && Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-4
    ? null
    : "Amount must be positive with at most 3 decimals";
}

export type CategoryCreate = z.input<typeof categoryCreate>;
export type CategoryUpdate = z.input<typeof categoryUpdate>;
export type ActivityCreate = z.input<typeof activityCreate>;
export type ActivityUpdate = z.input<typeof activityUpdate>;
export type LogCreate = z.input<typeof logCreate>;
export type LogUpdate = z.input<typeof logUpdate>;
export type LogRestore = z.input<typeof logRestore>;
export type HistoryQuery = z.output<typeof historyQuery>;
export type CalendarQuery = z.output<typeof calendarQuery>;
export type OrderUpdate = z.input<typeof orderUpdate>;
export type GoalSave = z.input<typeof goalSave>;
export type GoalDto = { activityId: string; period: GoalPeriod; target: number; intervalDays: number | null; enabled: boolean };
export type PrivacyUpdate = z.input<typeof privacyUpdate>;
export type PrivateDetails = z.infer<typeof privateDetails>;

export const REMINDER_KINDS = ["SCHEDULED", "RECURRING", "ELAPSED", "MISSING", "WEEKLY_TARGET"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** A full rule: saving replaces it, so pausing is a save with `enabled: false`. */
export const reminderSave = z.strictObject({
  activityId: id,
  kind: z.enum(REMINDER_KINDS),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  date: z.iso.date().optional(),
  /** 1 = Monday ... 7 = Sunday. */
  weekdays: z.array(z.int().min(1).max(7)).max(7).optional(),
  intervalDays: z.int().min(1).max(3650).optional(),
  target: z.number().positive().max(MAX_AMOUNT).optional(),
  enabled: z.boolean(),
});
export type ReminderSave = z.infer<typeof reminderSave>;
export type ReminderDto = ReminderSave & { id: string };

/** What the rule is missing, or why its target does not suit the activity. */
export function reminderError(type: TrackingType, input: ReminderSave): string | null {
  if (!reminderSave.shape.time.safeParse(input.time).success) return "Choose a time";
  if (input.kind === "SCHEDULED") return input.date ? null : "Choose a date";
  if (input.kind === "ELAPSED") {
    const days = input.intervalDays;
    return days !== undefined && Number.isInteger(days) && days >= 1 && days <= 3650 ? null : "Enter 1 to 3650 days";
  }
  if (!input.weekdays?.length) return "Choose at least one weekday";
  if (input.kind !== "WEEKLY_TARGET") return null;
  return goalError(type, { period: "WEEKLY", target: input.target, enabled: true });
}

export const pushSubscribe = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }).max(2000),
  keys: z.strictObject({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type PushSubscribe = z.infer<typeof pushSubscribe>;
export const pushUnsubscribe = pushSubscribe.pick({ endpoint: true });
export type PushDto = { publicKey: string | null; devices: number };

export const tokenCreate = z.strictObject({ activityId: id, name });
export type TokenDto = { id: string; activityId: string; name: string; createdAt: string; lastUsedAt: string | null };

export const shortcutLog = z.strictObject({
  /** New for every tap and repeated on a retry: it is what prevents duplicates. */
  requestId: z.string().trim().min(8).max(100),
  activityId: id.optional(),
  occurredAt: z.iso.datetime({ offset: true }).optional(),
  value: z.number().optional(),
  durationSeconds: z.number().optional(),
  source: z.enum(["SHORTCUT", "NFC"]).optional(),
});
export type ShortcutLog = z.infer<typeof shortcutLog>;

export type CategoryDto = {
  id: string;
  name: string;
  icon: string;
  color: string;
  isPrivate: boolean;
  isArchived: boolean;
};

export type ActivityDto = {
  id: string;
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  trackingType: TrackingType;
  unit: string | null;
  defaultValue: number | null;
  isPrivate: boolean;
  isFavorite: boolean;
  isArchived: boolean;
};

export type LogDto = {
  id: string;
  activityId: string;
  occurredAt: string;
  value: number | null;
  durationSeconds: number | null;
  notes: string | null;
  /** Always null while private content is locked. */
  privateDetails: PrivateDetails | null;
  deleted: boolean;
  /** Rises with every change; an edit names the version it started from. */
  version: number;
};

/** `ordinary`: neither the activity nor its category is private, so it may be kept on the device. */
export type HistoryItem = LogDto & {
  activityName: string;
  icon: string;
  trackingType: TrackingType;
  unit: string | null;
  categoryId: string;
  ordinary: boolean;
};
export type HistoryDto = { timeZone: string; unlocked: boolean; items: HistoryItem[]; nextCursor: string | null };
export type CalendarDto = { timeZone: string; today: string; days: Record<string, number> };

export type HomeActivity = ActivityDto & {
  ordinary: boolean;
  todayCount: number;
  todayTotal: number | null;
  lastOccurredAt: string | null;
};

export type HomeDto = {
  timeZone: string;
  todayCount: number;
  unlocked: boolean;
  /** Show a generic "locked" notice. Independent of whether private data exists. */
  showLockedNotice: boolean;
  activities: HomeActivity[];
};

export type CatalogDto = { unlocked: boolean; categories: CategoryDto[]; activities: ActivityDto[] };
export type ActivityDetailDto = { timeZone: string; unlocked: boolean; activity: ActivityDto & { ordinary: boolean }; logs: LogDto[] };

/** The only server data kept on the device: nothing private, no notes. */
export type OfflineSnapshot = { timeZone: string; activities: HomeActivity[]; logs: LogDto[] };

export type PrivacyDto = {
  unlocked: boolean;
  /** Time left, so a wrong device clock cannot delay the lock. */
  remainingMs: number | null;
  discreetMode: boolean;
  excludePrivateFromStats: boolean;
  inactivityLockMinutes: number | null;
};
