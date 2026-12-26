import { ArrowUpRightIcon, CalendarClockIcon, ChartLineIcon, ReceiptTextIcon, RepeatIcon, WalletIcon } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { monthlyTotals } from "@/features/recurring/monthly-totals";
import { displayAmount } from "@/lib/format";
import { balanceRepository, bankAccountRepository } from "@/server/balance/repository";
import { investments } from "@/server/investments/repository";
import { paymentsRepository } from "@/server/payments/repository";
import { spendingPlanRepository } from "@/server/plans/repository";
import { recurringRepository } from "@/server/recurring/repository";

export async function WorkspaceOverview({ scope }: { scope: string }) {
  const [accounts, plans, payments, recurring, holdings] = await Promise.all([
    bankAccountRepository.list(scope),
    spendingPlanRepository.list(scope),
    paymentsRepository.list(scope),
    recurringRepository.list(scope),
    investments.list(scope),
  ]);
  const activeAccounts = accounts.filter((account) => !account.archived);
  const balances = await Promise.all(activeAccounts.map(({ id }) => balanceRepository.latest(scope, id)));
  const openPlans = plans.filter(({ status }) => status === "planned");
  const monthly = monthlyTotals(recurring);
  const cards = [
    {
      href: "/balance",
      label: "Balance",
      icon: WalletIcon,
      value: balances.some(Boolean) ? displayAmount(balances.reduce((sum, entry) => sum + (entry?.amountMinor ?? 0), 0)) : "No balance logged",
      detail: `${activeAccounts.length} active ${activeAccounts.length === 1 ? "account" : "accounts"}`,
    },
    {
      href: "/plans",
      label: "Plans",
      icon: CalendarClockIcon,
      value: `${openPlans.length} open ${openPlans.length === 1 ? "plan" : "plans"}`,
      detail: openPlans.length ? openPlans[0].title : plans.length ? "All plans completed" : "No plans yet",
    },
    {
      href: "/payments",
      label: "Payments",
      icon: ReceiptTextIcon,
      value: payments.length ? displayAmount(payments.reduce((sum, entry) => sum + entry.amountMinor, 0)) : "No payments yet",
      detail: `${payments.length} imported ${payments.length === 1 ? "payment" : "payments"}`,
    },
    {
      href: "/recurring",
      label: "Recurring",
      icon: RepeatIcon,
      value: monthly.count ? displayAmount(monthly.remaining) : "No recurring items",
      detail: "Remaining each month",
    },
    {
      href: "/investments",
      label: "Investments",
      icon: ChartLineIcon,
      value: `${holdings.length} ${holdings.length === 1 ? "holding" : "holdings"}`,
      detail: "Portfolio",
    },
  ];

  return (
    <section aria-label="Workspace finances" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map(({ href, label, icon: Icon, value, detail }) => (
        <Link key={href} href={href} className="group min-w-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Card className="h-full gap-3 transition-colors group-hover:ring-brand/35">
            <CardHeader className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Icon aria-hidden="true" className="size-4 text-brand" />
                {label}
              </CardTitle>
              <ArrowUpRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="break-words text-lg font-semibold tracking-tight tabular-nums">{value}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">{detail}</p>
            </CardContent>
          </Card>
        </Link>
      ))}
    </section>
  );
}
