import { z } from "zod";
import { amountInput } from "./amount";

export const budgetCategories = {
  groceries: "Groceries", dining: "Dining", transport: "Transport", housing: "Housing",
  bills: "Bills", shopping: "Shopping", travel: "Travel", health: "Health",
  entertainment: "Entertainment", other: "Other",
} as const;
export const budgetCategory = z.enum(Object.keys(budgetCategories) as [BudgetCategory, ...BudgetCategory[]]);
export type BudgetCategory = keyof typeof budgetCategories;
export const budgetMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

const nonnegative = amountInput.pipe(z.number().nonnegative("Enter an amount of zero or more."));
const positive = amountInput.pipe(z.number().positive("Enter an amount greater than zero."));

export const savingsGoalInput = z.object({
  id: z.uuid(), name: z.string().trim().min(1, "Enter a goal name.").max(100),
  target: positive, saved: nonnegative, targetDate: z.iso.date().nullable(),
  version: z.int().positive().optional(),
});
export const savingsGoalDeleteInput = savingsGoalInput.pick({ id: true }).extend({ version: z.int().positive() });
export type SavingsGoal = {
  id: string; name: string; targetMinor: number; savedMinor: number; targetDate: string | null; version: number;
};

export const budgetInput = z.object({ month: budgetMonth, category: budgetCategory, limit: positive });
export const budgetDeleteInput = budgetInput.omit({ limit: true });
export type Budget = { month: string; category: BudgetCategory; limitMinor: number };

export const netWorthInput = z.object({ liabilities: nonnegative });
export type NetWorthSnapshot = { date: string; bankMinor: number; investmentMinor: number; liabilitiesMinor: number };

const indiaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
export function financeToday() {
  return indiaDate.format(new Date());
}

export function netValue({ bankMinor, investmentMinor, liabilitiesMinor }: NetWorthSnapshot) {
  return bankMinor + investmentMinor - liabilitiesMinor;
}
