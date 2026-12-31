// Shared by the server and the client.
import type { GoalPeriod, TrackingType } from "@/lib/tracking/schemas";

/** One log placed in the owner's zone. `amount` is the value or the duration in seconds. */
export type Entry = { at: number; day: string; hour: number; amount: number | null };

/** `amount`: total (counter, duration), average (rating) or null (event, or no ratings). */
export type Period = { count: number; amount: number | null };

export type Stats = {
  lastOccurredAt: string | null;
  today: Period;
  week: Period;
  month: Period;
  lifetime: Period;
  /** Null below two entries. Elapsed days, not calendar days. */
  averageIntervalDays: number | null;
  longestGapDays: number | null;
  /** Null below the minimum sample or on a tie. */
  commonHour: number | null;
  /** 0 is Monday. */
  commonWeekday: number | null;
};

export type Bucket = Period & {
  /** First day of the bucket. */
  key: string;
  /** Still running, so not comparable with complete ones. */
  partial: boolean;
};

export type MonthComparison = {
  days: number;
  current: number;
  /** The same number of days at the start of last month. */
  previousSameDays: number;
  previousFull: number;
  /** Percent; null when there is no fair baseline, with the reason. */
  change: number | null;
  reason: string | null;
};

export type Charts = {
  firstDay: string | null;
  /** Entries per day from `from` (a Monday) through today. */
  heatmap: { from: string; to: string; days: Record<string, number> };
  daily: Bucket[];
  /** `trend` is the mean count of the four complete weeks up to this one. */
  weekly: (Bucket & { trend: number | null })[];
  monthly: Bucket[];
  hours: number[];
  /** Monday first. */
  weekdays: number[];
  months: MonthComparison;
};

export type GoalStatus = {
  activityId: string;
  period: GoalPeriod;
  /** Times, amount or seconds; unused for intervals. */
  target: number;
  intervalDays: number | null;
  /** Past complete periods (or gaps) that met the current goal. */
  history: { met: number; total: number };
} & (
  | { period: "DAILY" | "WEEKLY" | "MONTHLY"; current: number; reached: boolean; periodStart: string; periodEnd: string }
  | { period: "INTERVAL"; lastDay: string | null; dueDay: string | null; overdueDays: number }
);

export type ActivityInfo = {
  id: string;
  name: string;
  icon: string;
  trackingType: TrackingType;
  unit: string | null;
  isArchived: boolean;
};

export type Observations = { items: string[]; missing: string | null };

export type CompareGroup = { days: number; withB: number; ratingB: number | null };
export type Comparison = {
  a: string;
  b: string;
  /** Complete days both had been tracked; null when there are none. */
  from: string | null;
  to: string | null;
  days: number;
  daysA: number;
  daysB: number;
  both: number;
  weekly: { key: string; a: number; b: number }[];
  withA: CompareGroup | null;
  withoutA: CompareGroup | null;
  /** Why figures are missing. */
  note: string | null;
};

export type ActivityStatsDto = {
  timeZone: string;
  activity: ActivityInfo;
  stats: Stats;
  goal: GoalStatus | null;
  heatmap: Charts["heatmap"];
};

export type InsightsDto = {
  timeZone: string;
  unlocked: boolean;
  /** Unlocked, but the owner keeps private entries out of general statistics. */
  privateExcluded: boolean;
  activities: ActivityInfo[];
  selected: string | null;
  stats: Stats;
  charts: Charts;
  goals: GoalStatus[];
  observations: Observations;
  comparison: Comparison | null;
};
