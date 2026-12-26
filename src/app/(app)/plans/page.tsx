import type { Metadata } from "next";
import { PlansView } from "@/features/plans/plans-view";
import { requireWorkspace } from "@/server/workspaces/http";
import { spendingPlanRepository } from "@/server/plans/repository";

export const metadata: Metadata = { title: "Plans" };

export default async function PlansPage() {
  const { scope } = await requireWorkspace();
  return <PlansView plans={await spendingPlanRepository.list(scope)} />;
}
