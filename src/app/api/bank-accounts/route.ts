import { NextResponse } from "next/server";
import { bankAccountInput, bankAccountUpdateInput } from "@/lib/balance";
import { isSameOrigin } from "@/server/auth/http";
import { requestWorkspace } from "@/server/workspaces/http";
import { bankAccountRepository } from "@/server/balance/repository";
import { isConditionFailure } from "@/server/db";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function save(request: Request, creating: boolean) {
  if (!isSameOrigin(request)) return json({ error: "Invalid request origin." }, 403);

  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const body = await request.json().catch(() => null);

    if (creating) {
      const input = bankAccountInput.safeParse(body);
      if (!input.success) return json({ error: input.error.issues[0]?.message ?? "Check the account details." }, 400);
      const account = { ...input.data, archived: false };
      try {
        await bankAccountRepository.create(context.scope, account);
        return json({ account }, 201);
      } catch (error) {
        if (!isConditionFailure(error)) throw error;
        const existing = await bankAccountRepository.get(context.scope, account.id);
        if (existing?.name === account.name) return json({ account: existing });
        return json({ error: "This account was already added. Close the form and refresh your accounts." }, 409);
      }
    }

    const input = bankAccountUpdateInput.safeParse(body);
    if (!input.success) return json({ error: input.error.issues[0]?.message ?? "Check the account details." }, 400);
    const account = await bankAccountRepository.get(context.scope, input.data.id);
    if (!account) return json({ error: "Bank account not found." }, 404);
    const patch = input.data.action === "rename" ? { name: input.data.name } : { archived: input.data.archived };
    return json({ account: await bankAccountRepository.update(context.scope, account, patch) });
  } catch (error) {
    console.error("Bank account save failed", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "Couldn’t save the bank account. Try again." }, 500);
  }
}

export function POST(request: Request) {
  return save(request, true);
}

export function PATCH(request: Request) {
  return save(request, false);
}
