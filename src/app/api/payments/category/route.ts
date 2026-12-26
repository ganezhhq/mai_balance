import { z } from "zod";
import { budgetCategory } from "@/lib/finance";
import { paymentDeleteInput } from "@/lib/payments";
import { authJson, isSameOrigin } from "@/server/auth/http";
import { isConditionFailure } from "@/server/db";
import { paymentsRepository } from "@/server/payments/repository";
import { requestWorkspace } from "@/server/workspaces/http";

const categoryInput = z.object({ id: paymentDeleteInput.shape.id, category: budgetCategory.nullable() });

export async function PATCH(request: Request) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const input = categoryInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return authJson({ error: "Choose a valid payment category." }, 400);
    await paymentsRepository.categorize(context.scope, input.data.id, input.data.category);
    return authJson({ updated: true });
  } catch (error) {
    if (isConditionFailure(error)) return authJson({ error: "This payment is no longer available." }, 404);
    return authJson({ error: "Couldn’t categorize the payment." }, 500);
  }
}
