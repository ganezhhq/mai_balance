import { financeToday } from "@/lib/finance";
import { investmentMetal, investmentValue } from "@/lib/investments";
import { balanceRepository, bankAccountRepository } from "../balance/repository";
import { metalQuotes } from "../investments/quotes";
import { investments } from "../investments/repository";

export async function currentAssets(scope: string) {
  const date = financeToday();
  const [accounts, holdings] = await Promise.all([bankAccountRepository.list(scope), investments.list(scope)]);
  const active = accounts.filter(({ archived }) => !archived);
  const [balances, quotes] = await Promise.all([
    Promise.all(active.map(({ id }) => balanceRepository.latest(scope, id, date))),
    holdings.some(({ category }) => investmentMetal(category)) ? metalQuotes() : null,
  ]);
  let investmentMinor = 0;
  let unpriced = 0;
  for (const holding of holdings) {
    const value = investmentValue(holding, quotes);
    if (value === null) unpriced += 1;
    else investmentMinor += value;
  }
  return {
    date, bankMinor: balances.reduce((sum, balance) => sum + (balance?.amountMinor ?? 0), 0),
    investmentMinor, unpriced, cachedQuotes: Boolean(quotes?.cached),
  };
}
