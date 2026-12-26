import { NextResponse } from "next/server";
import type { z } from "zod";
import { balanceDeleteInput, balanceInput, balanceUpdateInput, type BalanceEntry } from "@/lib/balance";
import { isSameOrigin } from "@/server/auth/http";
import { requestWorkspace } from "@/server/workspaces/http";
import { balanceRepository, bankAccountRepository } from "@/server/balance/repository";
import { isConditionFailure } from "@/server/db";

function balanceJson(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function save(request: Request, editing: boolean) {
  if (!isSameOrigin(request)) return balanceJson({ error: "Invalid request origin." }, 403);

  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;

    const body = await request.json().catch(() => null);
    const schema: z.ZodType<{ accountId: string; date: string; amount: number; previousAmountMinor?: number }> =
      editing ? balanceUpdateInput : balanceInput;
    const input = schema.safeParse(body);
    if (!input.success) return balanceJson({ error: input.error.issues[0]?.message ?? "Check the balance entry." }, 400);

    const { accountId, date, amount } = input.data;
    const account = await bankAccountRepository.get(context.scope, accountId);
    if (!account) return balanceJson({ error: "Bank account not found." }, 404);
    if (account.archived) return balanceJson({ error: "Restore this bank account before changing its balance." }, 409);

    const entry: BalanceEntry = { date, amountMinor: amount };
    if (input.data.previousAmountMinor !== undefined) {
      await balanceRepository.update(context.scope, accountId, entry, input.data.previousAmountMinor);
    } else {
      await balanceRepository.create(context.scope, accountId, entry);
    }
    return balanceJson({ entry }, editing ? 200 : 201);
  } catch (error) {
    if (isConditionFailure(error)) {
      return balanceJson({
        error: editing
          ? "This entry changed. Select it again to edit the latest value."
          : "There’s already an entry for this date. Edit it from Balance history.",
      }, 409);
    }

    console.error("Balance save failed", error instanceof Error ? error.name : "Unknown error");
    return balanceJson({ error: "Couldn’t save the balance. Try again." }, 500);
  }
}

export function POST(request: Request) {
  return save(request, false);
}

export function PATCH(request: Request) {
  return save(request, true);
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return balanceJson({ error: "Invalid request origin." }, 403);

  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;

    const input = balanceDeleteInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return balanceJson({ error: "Select a valid balance entry to delete." }, 400);

    const { accountId, date, previousAmountMinor } = input.data;
    const account = await bankAccountRepository.get(context.scope, accountId);
    if (!account) return balanceJson({ error: "Bank account not found." }, 404);
    if (account.archived) return balanceJson({ error: "Restore this bank account before changing its balance." }, 409);

    await balanceRepository.delete(context.scope, accountId, date, previousAmountMinor);
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isConditionFailure(error)) {
      return balanceJson({ error: "This balance changed. Close this dialog and select the updated entry." }, 409);
    }
    console.error("Balance delete failed", error instanceof Error ? error.name : "Unknown error");
    return balanceJson({ error: "Couldn’t delete the balance. Try again." }, 500);
  }
}
