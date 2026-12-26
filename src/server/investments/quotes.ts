import { z } from "zod";
import { ibjaRatesUrl, quoteRefreshMs, type MetalQuoteKey, type MetalQuote, type MetalQuotes } from "@/lib/investments";

type PublishedRates = Omit<MetalQuotes, "cached">;
type Session = MetalQuote["session"];
const indiaDate = new Intl.DateTimeFormat("en-CA", { dateStyle: "short", timeZone: "Asia/Kolkata" });
const maximumFallbackAge = 7 * 24 * 60 * 60_000;
const gradeLabels = { "gold 999": "gold", "gold 916": "gold22", "gold 750": "gold18", "silver 999": "silver" } as const;
const number = /^(?:\d+|\d{1,3}(?:,\d{2,3})+)(?:\.\d{1,2})?$/;

function cells(row: string) {
  return [...row.matchAll(/<t[hd]\b([^>]*)>([\s\S]*?)<\/t[hd]\s*>/gi)].map(([, attrs, content]) => ({
    label: /\bdata-label\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1].trim().toLowerCase(),
    value: content.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/\s+/g, " ").trim(),
  }));
}

function parseDate(text: string) {
  const match = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(text);
  if (!match) return null;
  const value = `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return z.iso.date().safeParse(value).success ? value : null;
}

export function parseIbjaRates(html: string, today: string): PublishedRates | null {
  const page = html.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "");
  const latest: PublishedRates = { gold: null, gold22: null, gold18: null, silver: null };
  if (!/gold\s+rates?\s+per\s+10\s*g(?:m|rams?)?\s*(?:&amp;|&)\s*silver\s+rates?\s+per\s+1\s*kg/i.test(page.replace(/<[^>]*>/g, " "))) return null;

  function add(metal: MetalQuoteKey, raw: string | undefined, publishedDate: string, session: Session) {
    if (!raw || !number.test(raw) || publishedDate > today) return;
    const amount = Number(raw.replaceAll(",", ""));
    if (!Number.isFinite(amount) || amount <= 0) return;
    const existing = latest[metal];
    if (existing && (existing.publishedDate > publishedDate || (existing.publishedDate === publishedDate && existing.session >= session))) return;
    latest[metal] = { inrPerGram: amount / (metal === "silver" ? 1000 : 10), publishedDate, session };
  }

  const previousHeading = /Previous\s+Dates\s+Rate/i.exec(page);
  const current = previousHeading ? page.slice(0, previousHeading.index) : page;
  const history = previousHeading ? page.slice(previousHeading.index) : "";
  const datedHeader = [...current.replace(/<[^>]*>/g, " ").matchAll(/\b\d{1,2}[/-]\d{1,2}[/-]\d{4}\b/g)].map(([date]) => parseDate(date))
    .filter((date): date is string => date !== null && date <= today).sort().at(-1);
  if (datedHeader) {
    for (const row of current.split(/<tr\b[^>]*>/i)) {
      const [label, am, pm] = cells(row).map(({ value }) => value);
      const key = label?.toLowerCase();
      if (!key || !Object.hasOwn(gradeLabels, key)) continue;
      const metal = gradeLabels[key as keyof typeof gradeLabels];
      add(metal, am, datedHeader, "AM");
      add(metal, pm, datedHeader, "PM");
    }
  }

  for (const row of history.split(/<tr\b[^>]*>/i)) {
    const values = cells(row);
    const dateCell = values.find(({ label }) => label === "am" || label === "pm");
    if (!dateCell) continue;
    const publishedDate = parseDate(dateCell.value);
    if (!publishedDate) continue;
    const session = dateCell.label === "pm" ? "PM" : "AM";
    for (const [label, grade] of Object.entries(gradeLabels)) {
      add(grade, values.find((cell) => cell.label === label)?.value, publishedDate, session);
    }
  }
  return Object.values(latest).some(Boolean) ? latest : null;
}

let last: { rates: PublishedRates; checkedAt: number } | undefined;
let pending: Promise<void> | undefined;
let nextCheck = 0;

export async function metalQuotes(): Promise<MetalQuotes | null> {
  if (!pending && Date.now() >= nextCheck) {
    pending = (async () => {
      try {
        const response = await fetch(ibjaRatesUrl, { cache: "no-store", signal: AbortSignal.timeout(6500) });
        if (!response.ok) return;
        const rates = parseIbjaRates(await response.text(), indiaDate.format(new Date()));
        if (rates) last = { rates, checkedAt: Date.now() };
      } catch {
        // Serve the last verified IBJA rates during a temporary outage.
      } finally {
        nextCheck = Date.now() + quoteRefreshMs;
        pending = undefined;
      }
    })();
  }
  await pending;
  const age = last ? Date.now() - last.checkedAt : Infinity;
  if (!last || age > maximumFallbackAge) return null;
  return { ...last.rates, cached: age >= quoteRefreshMs };
}
