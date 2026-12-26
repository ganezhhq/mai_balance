import { NextResponse } from "next/server";
import type { z } from "zod";
import { recurringDeleteInput, recurringInput, recurringUpdateInput, type RecurringRecord } from "@/lib/recurring";
import { isSameOrigin } from "@/server/auth/http";
import { requestWorkspace } from "@/server/workspaces/http";
import { isConditionFailure } from "@/server/db";
import { recurringRepository } from "@/server/recurring/repository";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function mutate(request: Request, method: "POST" | "PATCH" | "DELETE") {
  if (!isSameOrigin(request)) return json({ error: "Invalid request origin." }, 403);

  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const body = await request.json().catch(() => null);

    if (method === "DELETE") {
      const input = recurringDeleteInput.safeParse(body);
      if (!input.success) return json({ error: "Select a valid recurring item." }, 400);
      await recurringRepository.delete(context.scope, input.data.id, input.data.version);
      return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }

    const schema: z.ZodType<z.output<typeof recurringInput> & { version?: number }> =
      method === "PATCH" ? recurringUpdateInput : recurringInput;
    const input = schema.safeParse(body);
    if (!input.success) return json({ error: input.error.issues[0]?.message ?? "Check the recurring item details." }, 400);
    const { id, name, kind, amount, dayOfMonth, version } = input.data;
    const record: RecurringRecord = { id, name, kind, amountMinor: amount, dayOfMonth, version: (version ?? 0) + 1 };

    if (version !== undefined) {
      await recurringRepository.update(context.scope, record, version);
      return json({ record });
    }

    try {
      await recurringRepository.create(context.scope, record);
      return json({ record }, 201);
    } catch (error) {
      if (!isConditionFailure(error)) throw error;
      const existing = await recurringRepository.get(context.scope, id);
      if (existing?.name === name && existing.kind === kind && existing.amountMinor === amount && existing.dayOfMonth === dayOfMonth) {
        return json({ record: existing });
      }
      return json({ error: "This item was already saved. Reopen the form to add another." }, 409);
    }
  } catch (error) {
    if (isConditionFailure(error)) return json({ error: "This item changed. Close the dialog and select it again." }, 409);
    console.error("Recurring item request failed", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "Couldn’t update your recurring items. Try again." }, 500);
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
