import type { Metadata } from "next";
import { NetWorthView } from "@/features/finance/net-worth";
import { currentAssets } from "@/server/finance/net-worth";
import { financeRepository } from "@/server/finance/repository";
import { requireWorkspace } from "@/server/workspaces/http";

export const metadata: Metadata = { title: "Net Worth" };
export default async function NetWorthPage() {
  const { scope } = await requireWorkspace();
  const [assets, snapshots] = await Promise.all([currentAssets(scope), financeRepository.snapshots(scope)]);
  return <NetWorthView assets={assets} snapshots={snapshots} />;
}
