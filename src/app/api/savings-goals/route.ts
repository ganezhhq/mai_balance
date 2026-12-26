import { savingsGoalDeleteInput, savingsGoalInput } from "@/lib/finance";
import { authJson, isSameOrigin } from "@/server/auth/http";
import { isConditionFailure } from "@/server/db";
import { financeRepository } from "@/server/finance/repository";
import { requestWorkspace } from "@/server/workspaces/http";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const input = savingsGoalInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return authJson({ error: input.error.issues[0]?.message }, 400);
    const { id, name, target, saved, targetDate, version } = input.data;
    await financeRepository.saveGoal(context.scope, {
      id, name, targetMinor: target, savedMinor: saved, targetDate, version: (version ?? 0) + 1,
    }, version);
    return authJson({ saved: true }, version === undefined ? 201 : 200);
  } catch (error) {
    if (isConditionFailure(error)) return authJson({ error: "This goal changed. Refresh and try again." }, 409);
    return authJson({ error: "Couldn’t save the savings goal." }, 500);
  }
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const input = savingsGoalDeleteInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return authJson({ error: "Choose a valid goal." }, 400);
    await financeRepository.removeGoal(context.scope, input.data.id, input.data.version);
    return authJson({ removed: true });
  } catch (error) {
    if (isConditionFailure(error)) return authJson({ error: "This goal changed. Refresh and try again." }, 409);
    return authJson({ error: "Couldn’t remove the savings goal." }, 500);
  }
}
