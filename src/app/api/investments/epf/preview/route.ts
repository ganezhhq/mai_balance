import { maxStatementBytes } from "@/lib/payments";
import { authJson, isSameOrigin } from "@/server/auth/http";
import { epfClosingBalance } from "@/server/investments/epf-passbook";
import { statementLines } from "@/server/payments/pdf";
import { StatementError } from "@/server/payments/statement";
import { requestWorkspace } from "@/server/workspaces/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    if (Number(request.headers.get("content-length")) > maxStatementBytes + 16_384) {
      return authJson({ error: "Choose a PDF up to 10 MB." }, 413);
    }
    const form = await request.formData().catch(() => null);
    const file = form?.get("passbook");
    if (!(file instanceof File) || !file.size) return authJson({ error: "Choose an EPF passbook PDF." }, 400);
    if (file.size > maxStatementBytes) return authJson({ error: "Choose a PDF up to 10 MB." }, 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!new TextDecoder().decode(bytes.subarray(0, 1024)).includes("%PDF-")) {
      return authJson({ error: "Choose a valid PDF file." }, 400);
    }
    const balance = epfClosingBalance(await statementLines(bytes));
    if (!balance) return authJson({ error: "Couldn’t identify the closing EPF balance. Try a passbook for one member account and financial year, or enter the value manually." }, 422);
    return authJson(balance);
  } catch (error) {
    if (error instanceof StatementError) return authJson({ error: "Couldn’t read the passbook. Choose a text-based PDF downloaded from EPFO." }, 422);
    return authJson({ error: "Couldn’t preview the EPF passbook. Try again." }, 500);
  }
}
