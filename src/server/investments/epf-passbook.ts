import { z } from "zod";
import type { StatementLine } from "../payments/statement";

const closing = /\bclosing\s+balance\b/i;
const balanceDate = /\b(\d{2})[/-](\d{2})[/-](\d{4})\b/;
const currency = /^(?:₹\s*|Rs\.?\s*)?(\d{1,12}|\d{1,3}(?:,\d{2,3})+)(?:\.(\d{1,2}))?$/i;

export function epfClosingBalance(lines: StatementLine[]) {
  const text = lines.map((line) => line.map(({ text }) => text).join(" ")).join("\n");
  if (!/\b(?:EPF|PF)\s+Passbook\b|Employees['’]?\s+Provident\s+Fund\s+Organi[sz]ation/i.test(text)) return null;
  if (!/employee\s+share/i.test(text) || !/employer\s+share/i.test(text)) return null;
  const splitEmployee = /non[ -]taxable/i.test(text) && /(?<!non[ -])\btaxable\b/i.test(text);
  const pensionColumn = /pension\s+(?:share|contribution)/i.test(text);
  const closings = lines.filter((line) => closing.test(line.map(({ text }) => text).join(" ")));
  if (closings.length !== 1) return null;
  const pensionHeader = lines.flatMap((line) => line).find(({ text }) => /^pension\s+(?:share|contribution)/i.test(text));
  const balances = closings.flatMap((line) => {
    const label = line.findIndex(({ text }, index) => closing.test(text) ||
      (index < line.length - 1 && closing.test(text + " " + line[index + 1].text)));
    if (label < 0) return [];
    const afterLabel = line.slice(label).map(({ text }) => text).join(" ");
    const date = balanceDate.exec(afterLabel);
    const parsedDate = z.iso.date().safeParse(date ? `${date[3]}-${date[2]}-${date[1]}` : "");
    const amounts = line.slice(label + 1).flatMap(({ text, x, width }) => {
      const match = currency.exec(text.trim());
      return match ? [{ amount: Number(match[1].replaceAll(",", "")) * 100 + Number((match[2] ?? "").padEnd(2, "0")), right: x + width }] : [];
    });

    let employeeMinor: number;
    let employerMinor: number;
    if (amounts.length === 2 || (amounts.length === 3 && pensionColumn && !splitEmployee)) {
      // Two amounts can also mean the employer cell was blank while the pension column was populated.
      if (amounts.length === 2 && pensionHeader && amounts[1].right >= pensionHeader.x) return [];
      [employeeMinor, employerMinor] = amounts.map(({ amount }) => amount);
    } else if (amounts.length === 5 && splitEmployee && pensionColumn) {
      const [, nonTaxable, taxable, employer] = amounts.map(({ amount }) => amount);
      employeeMinor = nonTaxable + taxable;
      employerMinor = employer;
    } else {
      return [];
    }
    return [{ employeeMinor, employerMinor, asOf: parsedDate.success ? parsedDate.data : null }];
  });

  return balances.length === 1 ? balances[0] : null;
}
