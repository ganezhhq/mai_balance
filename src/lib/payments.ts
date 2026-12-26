import { z } from "zod";
import { legacyBankAccountId } from "./balance";
import type { BudgetCategory } from "./finance";

export const maxStatementBytes = 10 * 1024 * 1024;
export const maxImportRows = 500;

export const paymentRange = z.object({
  accountId: z.union([z.uuid(), z.literal(legacyBankAccountId)]),
  from: z.iso.date("Choose a from date."),
  to: z.iso.date("Choose a to date."),
});

export const paymentPreviewInput = paymentRange.extend({
  dateOrder: z.enum(["dmy", "mdy"]).default("dmy"),
}).refine(({ from, to }) => from <= to, "The from date must be on or before the to date.");

const statementPayment = z.object({
  date: z.iso.date(),
  description: z.string().trim().min(1).max(240),
  amountMinor: z.int().positive().max(99_999_999_999_999),
  occurrence: z.int().min(1).max(maxImportRows),
});

export const statementEmailId = z.string().regex(/^[a-f0-9]{64}$/);

export type StatementEmail = {
  id: string;
  bank: "Axis Bank" | "SBI";
  filename: string;
  receivedAt: number;
  reviewed: boolean;
};

export type StatementPayment = z.infer<typeof statementPayment>;

export type BankPayment = Omit<StatementPayment, "occurrence"> & {
  id: string;
  accountId: string;
  category?: BudgetCategory;
};

export const paymentImportInput = paymentRange.extend({
  rows: z.array(statementPayment).min(1, "Select at least one payment.").max(maxImportRows),
  emailId: statementEmailId.optional(),
}).refine(({ from, to, rows }) => from <= to && rows.every(({ date }) => from <= date && date <= to), {
  message: "Payments must be inside the selected date range.",
});

export const paymentDeleteInput = z.object({ id: z.string().regex(/^[a-f0-9]{64}$/) });
