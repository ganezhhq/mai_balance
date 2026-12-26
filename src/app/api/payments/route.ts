import { NextResponse } from "next/server";
import { paymentDeleteInput, paymentImportInput } from "@/lib/payments";
import { isSameOrigin } from "@/server/auth/http";
import { requestWorkspace } from "@/server/workspaces/http";
import { bankAccountRepository } from "@/server/balance/repository";
import { markEmailReviewed } from "@/server/payments/email-reviews";
import { mailboxConfigFor } from "@/server/payments/mailbox-config";
import { paymentsRepository } from "@/server/payments/repository";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function mutate(request: Request, deleting: boolean) {
  if (!isSameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const body = await request.json().catch(() => null);

    if (deleting) {
      const input = paymentDeleteInput.safeParse(body);
      if (!input.success) return json({ error: "Select a valid payment." }, 400);
      await paymentsRepository.delete(context.scope, input.data.id);
      return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }

    const input = paymentImportInput.safeParse(body);
    if (!input.success) return json({ error: input.error.issues[0]?.message ?? "Check the selected payments." }, 400);
    const { accountId, rows, emailId } = input.data;
    if (emailId && (!context.personal || !mailboxConfigFor(context.user))) {
      return json({ error: "Statement email is unavailable for this account." }, 404);
    }
    const account = await bankAccountRepository.get(context.scope, accountId);
    if (!account) return json({ error: "Bank account not found." }, 404);
    if (account.archived) return json({ error: "Choose an active bank account." }, 409);

    const result = await paymentsRepository.import(context.scope, accountId, rows);
    if (emailId) await markEmailReviewed(context.scope, emailId);
    return json(result, 201);
  } catch (error) {
    console.error("Payments request failed", error instanceof Error ? error.name : "Unknown error");
    return json({
      error: deleting ? "Couldn’t remove the payment. Try again." : "The import couldn’t finish. Retry to save any remaining payments.",
    }, 500);
  }
}

export function POST(request: Request) {
  return mutate(request, false);
}

export function DELETE(request: Request) {
  return mutate(request, true);
}
