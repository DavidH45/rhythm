// Server only. A goal is visible and editable exactly when its activity is.
import { getDb } from "@/lib/db";
import { AccessError, type Access } from "@/lib/server/access";
import { toGoal } from "@/lib/server/insights";
import { activityScope } from "@/lib/server/tracking";
import { goalError, type GoalDto, type GoalSave } from "@/lib/tracking/schemas";

async function findActivity(access: Access, id: string) {
  const activity = await getDb().activity.findFirst({
    where: { AND: [activityScope(access.includePrivate), { id }] },
    select: { trackingType: true },
  });
  if (!activity) throw new AccessError(404, "Not found");
  return activity;
}

export async function listGoals(access: Access): Promise<GoalDto[]> {
  const goals = await getDb().goal.findMany({
    where: { activity: activityScope(access.includePrivate) },
    orderBy: { createdAt: "asc" },
  });
  return goals.map(toGoal);
}

export async function saveGoal(access: Access, activityId: string, input: GoalSave): Promise<GoalDto> {
  const { trackingType } = await findActivity(access, activityId);
  const error = goalError(trackingType, input);
  if (error) throw new AccessError(422, error);
  const data = {
    period: input.period,
    target: input.target ?? 1,
    intervalDays: input.intervalDays ?? null,
    enabled: input.enabled,
  };
  return toGoal(await getDb().goal.upsert({ where: { activityId }, create: { activityId, ...data }, update: data }));
}

export async function deleteGoal(access: Access, activityId: string): Promise<void> {
  await findActivity(access, activityId);
  await getDb().goal.deleteMany({ where: { activityId } });
}
