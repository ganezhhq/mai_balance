import { NextResponse } from "next/server";
import { maxStatementBytes, paymentPreviewInput, statementEmailId } from "@/lib/payments";
import { isSameOrigin } from "@/server/auth/http";
import { requestWorkspace } from "@/server/workspaces/http";
import { bankAccountRepository } from "@/server/balance/repository";
import { downloadStatementEmail } from "@/server/payments/mailbox";
import { mailboxConfigFor } from "@/server/payments/mailbox-config";
import { statementLines } from "@/server/payments/pdf";
import { parseStatementPayments, StatementError } from "@/server/payments/statement";

export const runtime = "nodejs";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    if (Number(request.headers.get("content-length")) > maxStatementBytes + 16_384) {
      return json({ error: "Choose a PDF up to 10 MB." }, 413);
    }

    const form = await request.formData().catch(() => null);
    if (!form) return json({ error: "Choose a bank statement PDF." }, 400);
    const input = paymentPreviewInput.safeParse({
      accountId: form.get("accountId"),
      from: form.get("from"),
      to: form.get("to"),
      dateOrder: form.get("dateOrder") ?? undefined,
    });
    if (!input.success) return json({ error: input.error.issues[0]?.message ?? "Check the import details." }, 400);

    const account = await bankAccountRepository.get(context.scope, input.data.accountId);
    if (!account) return json({ error: "Bank account not found." }, 404);
    if (account.archived) return json({ error: "Choose an active bank account." }, 409);

    const password = form.get("password");
    if (typeof password === "string" && password.length > 256) return json({ error: "The PDF password is too long." }, 400);

    let bytes: Uint8Array;
    if (form.has("emailId")) {
      const emailId = statementEmailId.safeParse(form.get("emailId"));
      if (!emailId.success) return json({ error: "Choose an emailed statement." }, 400);
      const config = context.personal ? mailboxConfigFor(context.user) : null;
      if (!config) return json({ error: "Statement email is unavailable for this account." }, 404);
      bytes = await downloadStatementEmail(config, emailId.data);
    } else {
      const file = form.get("statement");
      if (!(file instanceof File) || !file.size) return json({ error: "Choose a bank statement PDF." }, 400);
      if (file.size > maxStatementBytes) return json({ error: "Choose a PDF up to 10 MB." }, 413);
      bytes = new Uint8Array(await file.arrayBuffer());
    }
    if (!new TextDecoder().decode(bytes.subarray(0, 1024)).includes("%PDF-")) {
      return json({ error: "Choose a valid PDF file." }, 400);
    }

    const lines = await statementLines(bytes, typeof password === "string" && password ? password : undefined);
    return json(parseStatementPayments(lines, input.data));
  } catch (error) {
    if (error instanceof StatementError) return json({ error: error.message }, 422);
    console.error("Statement preview failed", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "Couldn’t preview the bank statement. Try again." }, 500);
  }
}
