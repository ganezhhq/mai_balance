import { z } from "zod";
import { amountInput } from "./amount";

const planStatus = z.enum(["planned", "completed"]);

export type SpendingPlan = {
  id: string;
  title: string;
  estimateMinor: number;
  targetDate: string | null;
  status: z.infer<typeof planStatus>;
  createdAt: string;
  version: number;
};

export const spendingPlanInput = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1, "Enter a plan name.").max(100, "Use 100 characters or fewer."),
  estimate: amountInput.pipe(z.number().nonnegative("Enter an estimate of zero or more.")),
  targetDate: z.iso.date("Enter a valid target date.").nullable().default(null),
});

export const spendingPlanDeleteInput = z.object({
  id: z.uuid(),
  version: z.int().positive(),
});

export const spendingPlanUpdateInput = z.discriminatedUnion("action", [
  spendingPlanInput.extend({ action: z.literal("edit"), version: spendingPlanDeleteInput.shape.version }),
  spendingPlanDeleteInput.extend({ action: z.literal("status"), status: planStatus }),
]);
