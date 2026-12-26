import type { Metadata } from "next";
import { RecurringView } from "@/features/recurring/recurring-view";
import { requireWorkspace } from "@/server/workspaces/http";
import { recurringRepository } from "@/server/recurring/repository";

export const metadata: Metadata = { title: "Recurring payments" };

export default async function RecurringPage() {
  const { scope } = await requireWorkspace();
  return <RecurringView records={await recurringRepository.list(scope)} />;
}
