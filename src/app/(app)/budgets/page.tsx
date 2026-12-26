import type { Metadata } from "next";
import { BudgetsView } from "@/features/finance/budgets";
import { budgetMonth, financeToday } from "@/lib/finance";
import { financeRepository } from "@/server/finance/repository";
import { paymentsRepository } from "@/server/payments/repository";
import { requireWorkspace } from "@/server/workspaces/http";

export const metadata: Metadata = { title: "Budgets" };
export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const [{ scope }, params] = await Promise.all([requireWorkspace(), searchParams]);
  const parsed = budgetMonth.safeParse(params.month);
  const month = parsed.success ? parsed.data : financeToday().slice(0, 7);
  const [budgets, payments] = await Promise.all([financeRepository.budgets(scope, month), paymentsRepository.list(scope)]);
  return <BudgetsView key={month} month={month} budgets={budgets} payments={payments.filter(({ date }) => date.startsWith(month + "-"))} />;
}
