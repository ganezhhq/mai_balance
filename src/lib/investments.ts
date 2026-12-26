import { z } from "zod";
import { amountInput } from "./amount";

export const investmentCategories = {
  epf: "EPF",
  gold: "Gold",
  digitalGold: "Digital gold",
  silver: "Silver",
  digitalSilver: "Digital silver",
  mutualFund: "Mutual fund",
  fixedDeposit: "Fixed deposit",
  other: "Other",
} as const;

export type InvestmentCategory = keyof typeof investmentCategories;
export type Metal = "gold" | "silver";
export const goldKarats = ["24K", "22K", "18K"] as const;
export type GoldKarat = (typeof goldKarats)[number];
const goldQuoteKeys = { "24K": "gold", "22K": "gold22", "18K": "gold18" } as const;

export function investmentGoldKarat(investment: Investment): GoldKarat | null {
  if (investmentMetal(investment.category) !== "gold") return null;
  if (investment.goldKarat) return investment.goldKarat;
  if (investment.purity === 100 || investment.purity === 99.9) return "24K";
  if (investment.purity === 91.6 || investment.purity === 91.67) return "22K";
  return investment.purity === 75 ? "18K" : null;
}

export function investmentMetal(category: InvestmentCategory): Metal | null {
  if (category === "gold" || category === "digitalGold") return "gold";
  if (category === "silver" || category === "digitalSilver") return "silver";
  return null;
}

export type Investment = {
  id: string;
  name: string;
  category: InvestmentCategory;
  investedMinor: number;
  manualValueMinor: number | null;
  grams: number | null;
  purity: number | null;
  goldKarat?: GoldKarat;
  version: number;
};

export const ibjaRatesUrl = "https://ibjarates.com/";
export const ibjaBenchmarkPurity = 99.9;
export type MetalQuote = { inrPerGram: number; publishedDate: string; session: "AM" | "PM" };
export type MetalQuoteKey = "gold" | "gold22" | "gold18" | "silver";
export type MetalQuotes = Record<MetalQuoteKey, MetalQuote | null> & { cached: boolean };
export const quoteRefreshMs = 5 * 60_000;

const money = amountInput.pipe(z.number().nonnegative("Enter an amount of zero or more."));
const grams = z.string().trim().regex(/^\d{1,7}(?:\.\d{1,4})?$/, "Enter grams with up to four decimal places.")
  .transform(Number).pipe(z.number().positive("Enter a weight greater than zero."));
const purity = z.string().trim().regex(/^\d{1,3}(?:\.\d{1,2})?$/, "Enter purity as a percentage.")
  .transform(Number).pipe(z.number().gt(0, "Purity must be greater than zero.").max(100, "Purity can’t exceed 100%."));

const common = {
  id: z.uuid(),
  name: z.string().trim().min(1, "Enter an investment name.").max(100),
  invested: money,
};

export const investmentInput = z.discriminatedUnion("category", [
  z.object({ ...common, category: z.enum(["epf", "mutualFund", "fixedDeposit", "other"]), value: money }),
  z.object({ ...common, category: z.enum(["gold", "digitalGold"]), grams, goldKarat: z.enum(goldKarats) }),
  z.object({ ...common, category: z.enum(["silver", "digitalSilver"]), grams, purity }),
]);
export const investmentVersionInput = z.object({ id: z.uuid(), version: z.int().positive() });

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function displayRupees(amountMinor: number) {
  return rupees.format(amountMinor / 100);
}

export function investmentValue(investment: Investment, quotes: MetalQuotes | null) {
  const metal = investmentMetal(investment.category);
  if (!metal) return investment.manualValueMinor;
  if (investment.grams === null) return null;
  const karat = investmentGoldKarat(investment);
  if (karat) {
    const quote = quotes?.[goldQuoteKeys[karat]];
    return quote ? Math.round(quote.inrPerGram * investment.grams * 100) : null;
  }
  const quote = quotes?.[metal];
  if (!quote || investment.purity === null) return null;
  const benchmarkGrams = investment.grams * (investment.purity / ibjaBenchmarkPurity);
  return Math.round(quote.inrPerGram * benchmarkGrams * 100);
}
