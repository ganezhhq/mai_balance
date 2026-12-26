import { NextResponse } from "next/server";
import { investmentInput, investmentVersionInput, type Investment } from "@/lib/investments";
import { authJson, isSameOrigin } from "@/server/auth/http";
import { isConditionFailure } from "@/server/db";
import { investments } from "@/server/investments/repository";
import { requestWorkspace } from "@/server/workspaces/http";

async function mutate(request: Request, method: "POST" | "PATCH" | "DELETE") {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  try {
    const context = await requestWorkspace(request);
    if (!context.ok) return context.response;
    const body = await request.json().catch(() => null);
    let previousVersion: number | undefined;
    if (method !== "POST") {
      const checked = investmentVersionInput.safeParse(body);
      if (!checked.success) return authJson({ error: "Select a valid investment." }, 400);
      if (method === "DELETE") {
        await investments.remove(context.scope, checked.data.id, checked.data.version);
        return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
      }
      previousVersion = checked.data.version;
    }

    const input = investmentInput.safeParse(body);
    if (!input.success) return authJson({ error: input.error.issues[0]?.message ?? "Check the investment details." }, 400);
    const data = input.data;
    const holding: Investment = {
      id: data.id, name: data.name, category: data.category, investedMinor: data.invested,
      manualValueMinor: "value" in data ? data.value : null,
      grams: "grams" in data ? data.grams : null,
      purity: "purity" in data ? data.purity : null,
      ...("goldKarat" in data && { goldKarat: data.goldKarat }),
      version: (previousVersion ?? 0) + 1,
    };
    await investments.save(context.scope, holding, previousVersion);
    return authJson({ investment: holding }, method === "POST" ? 201 : 200);
  } catch (error) {
    if (isConditionFailure(error)) return authJson({ error: "This investment changed. Refresh the list and try again." }, 409);
    console.error("Investment update failed", error instanceof Error ? error.name : "Unknown error");
    return authJson({ error: "Couldn’t update this investment. Try again." }, 500);
  }
}

export function POST(request: Request) { return mutate(request, "POST"); }
export function PATCH(request: Request) { return mutate(request, "PATCH"); }
export function DELETE(request: Request) { return mutate(request, "DELETE"); }
