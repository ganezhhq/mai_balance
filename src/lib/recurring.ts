import { z } from "zod";
import { amountInput } from "./amount";

const recurringKind = z.enum(["income", "payment"]);

export type RecurringRecord = {
  id: string;
  name: string;
  kind: z.infer<typeof recurringKind>;
  amountMinor: number;
  dayOfMonth: number | null;
  version: number;
};

export const recurringInput = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1, "Enter a name.").max(100, "Use 100 characters or fewer."),
  kind: recurringKind,
  amount: amountInput.pipe(z.number().positive("Enter a monthly amount greater than zero.")),
  dayOfMonth: z.int().min(1).max(31, "Choose a day between 1 and 31.").nullable().default(null),
});

export const recurringDeleteInput = z.object({
  id: z.uuid(),
  version: z.int().positive(),
});

export const recurringUpdateInput = recurringInput.extend({
  version: recurringDeleteInput.shape.version,
});
