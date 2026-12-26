import { netWorthInput } from "@/lib/finance";
import { authJson, isSameOrigin } from "@/server/auth/http";
import { currentAssets } from "@/server/finance/net-worth";
import { financeRepository } from "@/server/finance/repository";
import { requestWorkspace } from "@/server/workspaces/http";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const input = netWorthInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return authJson({ error: input.error.issues[0]?.message }, 400);
    const { date, bankMinor, investmentMinor, unpriced } = await currentAssets(context.scope);
    if (unpriced) return authJson({ error: "Some investments have no current valuation. Try again when their rates are available." }, 409);
    await financeRepository.saveSnapshot(context.scope, { date, bankMinor, investmentMinor, liabilitiesMinor: input.data.liabilities });
    return authJson({ saved: true });
  } catch {
    return authJson({ error: "Couldn’t save the net worth snapshot." }, 500);
  }
}
