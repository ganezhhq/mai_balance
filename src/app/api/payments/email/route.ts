import type { StatementEmail } from "@/lib/payments";
import { authJson } from "@/server/auth/http";
import { requestWorkspace } from "@/server/workspaces/http";
import { reviewedEmailIds } from "@/server/payments/email-reviews";
import { checkStatementMail } from "@/server/payments/mailbox";
import { mailboxConfigFor } from "@/server/payments/mailbox-config";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const config = context.personal ? mailboxConfigFor(context.user) : null;
    if (!config) {
      return authJson({ error: "Statement email is unavailable for this account." }, 404);
    }
    const refresh = new URL(request.url).searchParams.has("refresh");
    const [{ entries, checkedAt }, reviewed] = await Promise.all([
      checkStatementMail(config, refresh ? 15_000 : undefined),
      reviewedEmailIds(context.scope),
    ]);
    const statements: StatementEmail[] = entries.map(({ id, bank, filename, receivedAt }) => ({
      id, bank, filename, receivedAt, reviewed: reviewed.has(id),
    }));
    return authJson({ statements, checkedAt });
  } catch {
    return authJson({ error: "Couldn’t check statement emails. Check the mailbox settings and try again." }, 502);
  }
}
