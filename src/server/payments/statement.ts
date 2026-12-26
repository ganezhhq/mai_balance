import { maxImportRows, type StatementPayment } from "@/lib/payments";

export type StatementCell = { text: string; x: number; width: number };
export type StatementLine = StatementCell[];
type DateOrder = "dmy" | "mdy";
type ColumnKind = "debit" | "credit" | "amount" | "balance" | "direction";
type Column = { kind: ColumnKind; x: number; width: number };
type Layout = { dateX: number; descriptionX: number; columns: Column[] };

const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function isoDate(year: string, month: number, day: number) {
  const y = year.length === 2 ? Number(year) + (Number(year) < 70 ? 2000 : 1900) : Number(year);
  const value = `${String(y).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

function transactionDate(text: string, order: DateOrder) {
  const ymd = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(text);
  if (ymd) return isoDate(ymd[1], Number(ymd[2]), Number(ymd[3]));
  const numeric = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(text);
  if (numeric) {
    const [month, day] = order === "mdy" ? [numeric[1], numeric[2]] : [numeric[2], numeric[1]];
    return isoDate(numeric[3], Number(month), Number(day));
  }
  const dayFirst = /^(\d{1,2})[ /.-]+([a-z]{3,9})[ ,/.-]+(\d{4}|\d{2})(?!\d)/i.exec(text);
  if (dayFirst) return isoDate(dayFirst[3], months.indexOf(dayFirst[2].slice(0, 3).toLowerCase()) + 1, Number(dayFirst[1]));
  const monthFirst = /^([a-z]{3,9})[ /.-]+(\d{1,2})[ ,/.-]+(\d{4}|\d{2})(?!\d)/i.exec(text);
  if (monthFirst) return isoDate(monthFirst[3], months.indexOf(monthFirst[1].slice(0, 3).toLowerCase()) + 1, Number(monthFirst[2]));
  return null;
}

function columnKind(text: string): ColumnKind | undefined {
  const debit = /\b(debits?|withdrawals?|money out|paid out|outflows?)\b/i.test(text);
  const credit = /\b(credits?|deposits?|money in|paid in|inflows?)\b/i.test(text);
  if (debit && credit) return "amount";
  if (debit) return "debit";
  if (credit) return "credit";
  if (/\bbalance\b/i.test(text)) return "balance";
  if (/^(amount|transaction amount|txn amount)(?:\b|$)/i.test(text)) return "amount";
  if (/^(?:dr\s*[/–-]\s*cr|cr\s*[/–-]\s*dr|type|txn type)$/i.test(text)) return "direction";
}

function headerLayout(line: StatementLine): Layout | undefined {
  const dates = line.filter(({ text }) => /^(?:(?:transaction|txn|tran|trans|posting|value|booking|posted)\s+)?date\b/i.test(text));
  const date = dates.find(({ text }) => /^(?:transaction|txn|tran|trans)\b/i.test(text)) ?? dates[0];
  const description = line.find(({ text }) => /^(?:transaction\s+)?(?:description|narration|particulars|details|remarks)\b/i.test(text));
  if (!date || !description || description.x <= date.x) return;
  const columns = line.flatMap(({ text, x, width }) => {
    const kind = x > description.x ? columnKind(text) : undefined;
    return kind ? [{ kind, x, width }] : [];
  });
  if (!columns.some(({ kind }) => kind === "debit" || kind === "amount")) return;
  return { dateX: date.x, descriptionX: description.x, columns };
}

function startOfColumn(column: Column) {
  return column.x - Math.max(8, Math.min(18, column.width * 0.4));
}

function readColumns(line: StatementLine, layout: Layout) {
  const values: Partial<Record<ColumnKind, string>> = {};
  for (const cell of line) {
    const center = cell.x + cell.width / 2;
    const column = layout.columns.findLast((header) => center >= startOfColumn(header));
    if (!column) continue;
    values[column.kind] = [values[column.kind], cell.text].filter(Boolean).join(" ");
  }
  return values;
}

function readAmount(input: string | undefined) {
  const text = input?.trim();
  if (!text || /^[-–—]$/.test(text)) return null;
  const marker = /(DR|CR|debit|credit)$/i.exec(text)?.[1].toLowerCase();
  const unmarked = text.replace(/\s*(?:DR|CR|debit|credit)$/i, "").trim();
  const monetary = unmarked.replace(/(?:\b(?:INR|USD|GBP|EUR|AUD|CAD)\b|\bRs\.?|[₹$£€¥])/gi, "").trim();
  const negative = /^\(|^[−-]|[−-]$/.test(monetary);
  const number = monetary.replace(/^\((.*)\)$/, "$1").replace(/^[+−-]\s*|\s*[−-]$/g, "").trim();
  if (!/^(?:\d{1,3}(?:,\d{2,3})+|\d{1,12})(?:\.\d{1,2})?$/.test(number)) return undefined;
  const [whole, cents = ""] = number.replace(/,/g, "").split(".");
  if (whole.length > 12) return undefined;
  return {
    minor: Number(whole) * 100 + Number(cents.padEnd(2, "0")),
    debit: marker === "dr" || marker === "debit" || negative,
    credit: marker === "cr" || marker === "credit",
  };
}

export class StatementError extends Error {}

export function parseStatementPayments(lines: StatementLine[], { from, to, dateOrder }: {
  from: string;
  to: string;
  dateOrder: DateOrder;
}) {
  let layout: Layout | undefined;
  let unreadable = 0;
  const rows: StatementPayment[] = [];
  const occurrences = new Map<string, number>();

  for (const line of lines) {
    const header = headerLayout(line);
    if (header) {
      layout = header;
      continue;
    }
    if (!layout) continue;

    const { dateX, descriptionX, columns } = layout;
    const dateText = line.filter(({ x }) => x >= dateX - 12 && x < descriptionX - 3)
      .map(({ text }) => text).join(" ").trim();
    const date = transactionDate(dateText, dateOrder);
    if (!date || date < from || date > to) continue;

    const values = readColumns(line, layout);
    const debit = readAmount(values.debit);
    const credit = readAmount(values.credit);
    const amount = readAmount(values.amount);
    const direction = values.direction?.trim().toLowerCase();
    if (debit === undefined || credit === undefined || amount === undefined || (debit?.minor && credit?.minor)) {
      unreadable += 1;
      continue;
    }
    const outgoing = debit?.minor && !debit.credit
      ? debit.minor
      : amount?.minor && !amount.credit && (amount.debit || direction === "dr" || direction === "debit")
        ? amount.minor
        : 0;
    if (!outgoing) continue;

    const description = line
      .filter((cell) => cell.x >= descriptionX - 6 && cell.x + cell.width / 2 < startOfColumn(columns[0]))
      .map(({ text }) => text).join(" ").replace(/\s+/g, " ").trim().slice(0, 240);
    if (!description) {
      unreadable += 1;
      continue;
    }

    const identity = JSON.stringify([date, outgoing, description.toLowerCase()]);
    const occurrence = (occurrences.get(identity) ?? 0) + 1;
    occurrences.set(identity, occurrence);
    rows.push({ date, description, amountMinor: outgoing, occurrence });
    if (rows.length > maxImportRows) throw new StatementError(`Select a shorter range with at most ${maxImportRows} payments.`);
  }

  if (!layout) throw new StatementError("Couldn’t find a transaction table with a date, description, and debit or signed amount column.");
  return { rows, unreadable };
}
