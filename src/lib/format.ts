const amountFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const tickAmountFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat("en", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});
const tickDateFormat = new Intl.DateTimeFormat("en", {
  month: "short", day: "numeric", timeZone: "UTC",
});

export function todayInBrowser() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function displayAmount(amountMinor: number) {
  return amountFormat.format(amountMinor / 100);
}

export function displayChange(amountMinor: number) {
  return `${amountMinor > 0 ? "+" : ""}${displayAmount(amountMinor)}`;
}

export function displayDate(date: string | number) {
  return dateFormat.format(typeof date === "number" ? date : new Date(`${date}T00:00:00Z`));
}

export function displayDateRange(start: string, end: string) {
  return dateFormat.formatRange(new Date(`${start}T00:00:00Z`), new Date(`${end}T00:00:00Z`));
}

export function displayAxisAmount(amountMinor: number) {
  return tickAmountFormat.format(amountMinor / 100);
}

export function displayAxisDate(timestamp: number, showYear: boolean) {
  return showYear ? displayDate(timestamp) : tickDateFormat.format(timestamp);
}
