import { NextResponse } from "next/server";
import { spendingPlanDeleteInput, spendingPlanInput, spendingPlanUpdateInput, type SpendingPlan } from "@/lib/plans";
import { isSameOrigin } from "@/server/auth/http";
import { requestWorkspace } from "@/server/workspaces/http";
import { isConditionFailure } from "@/server/db";
import { spendingPlanRepository } from "@/server/plans/repository";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function mutate(request: Request, method: "POST" | "PATCH" | "DELETE") {
  if (!isSameOrigin(request)) return json({ error: "Invalid request origin." }, 403);

  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const body = await request.json().catch(() => null);

    if (method === "POST") {
      const input = spendingPlanInput.safeParse(body);
      if (!input.success) return json({ error: input.error.issues[0]?.message ?? "Check the plan details." }, 400);
      const { id, title, estimate, targetDate } = input.data;
      const plan: SpendingPlan = {
        id, title, estimateMinor: estimate, targetDate, status: "planned", createdAt: new Date().toISOString(), version: 1,
      };
      try {
        await spendingPlanRepository.create(context.scope, plan);
        return json({ plan }, 201);
      } catch (error) {
        if (!isConditionFailure(error)) throw error;
        const existing = await spendingPlanRepository.get(context.scope, id);
        if (existing?.title === title && existing.estimateMinor === estimate && existing.targetDate === targetDate) {
          return json({ plan: existing });
        }
        return json({ error: "This plan was already saved. Reopen the form to add another." }, 409);
      }
    }

    if (method === "DELETE") {
      const input = spendingPlanDeleteInput.safeParse(body);
      if (!input.success) return json({ error: "Select a valid plan to delete." }, 400);
      await spendingPlanRepository.delete(context.scope, input.data.id, input.data.version);
      return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }

    const input = spendingPlanUpdateInput.safeParse(body);
    if (!input.success) return json({ error: input.error.issues[0]?.message ?? "Check the plan details." }, 400);
    const plan = await spendingPlanRepository.get(context.scope, input.data.id);
    if (!plan) return json({ error: "Plan not found." }, 404);
    const patch = input.data.action === "edit"
      ? { title: input.data.title, estimateMinor: input.data.estimate, targetDate: input.data.targetDate }
      : { status: input.data.status };
    const updated = { ...plan, ...patch, version: plan.version + 1 };
    await spendingPlanRepository.update(context.scope, updated, input.data.version);
    return json({ plan: updated });
  } catch (error) {
    if (isConditionFailure(error)) return json({ error: "This plan changed. Close this dialog and try again." }, 409);
    console.error("Spending plan request failed", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "Couldn’t update your plans. Try again." }, 500);
  }
}

export function POST(request: Request) {
  return mutate(request, "POST");
}

export function PATCH(request: Request) {
  return mutate(request, "PATCH");
}

export function DELETE(request: Request) {
  return mutate(request, "DELETE");
}
