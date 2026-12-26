import type { Metadata } from "next";
import { SavingsGoalsView } from "@/features/finance/savings-goals";
import { financeRepository } from "@/server/finance/repository";
import { requireWorkspace } from "@/server/workspaces/http";

export const metadata: Metadata = { title: "Savings Goals" };
export default async function SavingsGoalsPage() {
  const { scope } = await requireWorkspace();
  return <SavingsGoalsView goals={await financeRepository.goals(scope)} />;
}
