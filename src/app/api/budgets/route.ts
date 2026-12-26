import { budgetDeleteInput, budgetInput } from "@/lib/finance";
import { authJson, isSameOrigin } from "@/server/auth/http";
import { financeRepository } from "@/server/finance/repository";
import { requestWorkspace } from "@/server/workspaces/http";

async function mutate(request: Request, remove: boolean) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const body = await request.json().catch(() => null);
    if (remove) {
      const input = budgetDeleteInput.safeParse(body);
      if (!input.success) return authJson({ error: "Choose a valid budget." }, 400);
      await financeRepository.removeBudget(context.scope, input.data.month, input.data.category);
    } else {
      const input = budgetInput.safeParse(body);
      if (!input.success) return authJson({ error: input.error.issues[0]?.message }, 400);
      const { month, category, limit } = input.data;
      await financeRepository.saveBudget(context.scope, { month, category, limitMinor: limit });
    }
    return authJson({ updated: true });
  } catch {
    return authJson({ error: "Couldn’t update the budget." }, 500);
  }
}

export function POST(request: Request) { return mutate(request, false); }
export function DELETE(request: Request) { return mutate(request, true); }
