import { z } from "zod";
import { amountInput } from "./amount";

export type BalanceEntry = {
  date: string;
  amountMinor: number;
};

export type BankAccount = {
  id: string;
  name: string;
  archived: boolean;
};

export type BankAccountSummary = BankAccount & { latest: BalanceEntry | null };

export const legacyBankAccountId = "legacy";
const bankAccountId = z.union([z.uuid(), z.literal(legacyBankAccountId)]);
const bankAccountName = z.string().trim().min(1, "Enter an account name.").max(60, "Use 60 characters or fewer.");

export const bankAccountInput = z.object({ id: z.uuid(), name: bankAccountName });
export const bankAccountUpdateInput = z.discriminatedUnion("action", [
  z.object({ id: bankAccountId, action: z.literal("rename"), name: bankAccountName }),
  z.object({ id: bankAccountId, action: z.literal("archive"), archived: z.boolean() }),
]);

export function bankAccountHref(id: string) {
  return `/balance?account=${encodeURIComponent(id)}`;
}

export const balanceInput = z.object({
  accountId: bankAccountId,
  date: z.iso.date("Enter a valid date."),
  amount: amountInput,
});

export const balanceUpdateInput = balanceInput.extend({
  previousAmountMinor: z.int(),
});

export const balanceDeleteInput = balanceUpdateInput.pick({
  accountId: true,
  date: true,
  previousAmountMinor: true,
});
