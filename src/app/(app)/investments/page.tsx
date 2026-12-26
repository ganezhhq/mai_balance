import type { Metadata } from "next";
import { InvestmentsView } from "@/features/investments/investments-view";
import { investments } from "@/server/investments/repository";
import { requireWorkspace } from "@/server/workspaces/http";

export const metadata: Metadata = { title: "Investments" };

export default async function InvestmentsPage() {
  const { scope } = await requireWorkspace();
  return <InvestmentsView holdings={await investments.list(scope)} />;
}
