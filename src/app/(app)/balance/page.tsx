import type { Metadata } from "next";
import { BalanceView } from "@/features/balance/balance-view";
import { BankAccounts } from "@/features/balance/bank-accounts";
import { combinedTimeline } from "@/lib/balance-timeline";
import { requireWorkspace } from "@/server/workspaces/http";
import { balanceRepository, bankAccountRepository } from "@/server/balance/repository";

export const metadata: Metadata = { title: "Balance" };

export default async function BalancePage({ searchParams }: {
  searchParams: Promise<{ account?: string | string[] }>;
}) {
  const [{ scope }, { account }] = await Promise.all([requireWorkspace(), searchParams]);
  const accounts = await bankAccountRepository.list(scope);
  const data = await Promise.all(accounts.map(async (item) => ({
    account: item,
    entries: await balanceRepository.list(scope, item.id),
  })));
  const selected = data.find((item) => item.account.id === account);
  const total = combinedTimeline(data.filter((item) => !item.account.archived).map((item) => item.entries));
  const summaries = data.map((item) => ({ ...item.account, latest: item.entries.at(-1) ?? null }));

  return (
    <>
      <BankAccounts accounts={summaries} selected={selected?.account} total={total.at(-1)} />
      {accounts.length > 0 && (
        <BalanceView
          account={selected?.account}
          entries={selected?.entries ?? total}
        />
      )}
    </>
  );
}
