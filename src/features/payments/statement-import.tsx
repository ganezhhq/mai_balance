"use client";

import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";

import { FileUpIcon, ListChecksIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { BankAccount } from "@/lib/balance";
import { displayAmount, displayDateRange } from "@/lib/format";
import { maxStatementBytes, paymentPreviewInput, type StatementEmail, type StatementPayment } from "@/lib/payments";

const dateOrders = [
  { value: "dmy", label: "Day / Month / Year" },
  { value: "mdy", label: "Month / Day / Year" },
] as const;

type Preview = {
  accountId: string;
  from: string;
  to: string;
  rows: StatementPayment[];
  unreadable: number;
};

export function StatementImport({ accounts, disabled, email, onImported }: {
  accounts: BankAccount[];
  disabled: boolean;
  email?: StatementEmail;
  onImported?: (id: string) => void;
}) {
  const workspaceFetch = useWorkspaceFetch();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [dateOrder, setDateOrder] = useState<"dmy" | "mdy">("dmy");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const options = accounts.map(({ id, name }) => ({ value: id, label: name }));
  const total = preview?.rows.reduce((sum, row, index) => sum + (selected.has(index) ? row.amountMinor : 0), 0) ?? 0;

  function changeOpen(next: boolean) {
    if (pending) return;
    if (next) {
      setAccountId(accounts.length === 1 ? accounts[0].id : null);
      setDateOrder("dmy");
      setPreview(null);
      setError("");
      setNotice("");
    }
    setOpen(next);
  }

  async function read(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    if (!accountId) {
      setError("Choose the bank account for this statement.");
      return;
    }
    const data = new FormData(event.currentTarget);
    const range = paymentPreviewInput.safeParse({ accountId, from: data.get("from"), to: data.get("to"), dateOrder });
    if (!range.success) {
      setError(range.error.issues[0]?.message ?? "Check the import dates.");
      return;
    }
    const file = data.get("statement");
    if (!email && (!(file instanceof File) || !file.size || file.size > maxStatementBytes)) {
      setError("Choose a bank statement PDF up to 10 MB.");
      return;
    }

    data.set("accountId", accountId);
    data.set("dateOrder", dateOrder);
    if (email) data.set("emailId", email.id);
    setPending(true);
    try {
      const response = await workspaceFetch("/api/payments/preview", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Couldn’t read the statement. Try again.");
        return;
      }
      const rows: StatementPayment[] = result.rows;
      setPreview({ ...range.data, rows, unreadable: result.unreadable });
      setSelected(new Set(rows.map((_, index) => index)));
    } catch {
      setError("Couldn’t read the statement. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function save() {
    if (!preview || !selected.size || pending) return;
    setError("");
    setPending(true);
    try {
      const response = await workspaceFetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: preview.accountId,
          from: preview.from,
          to: preview.to,
          rows: preview.rows.filter((_, index) => selected.has(index)),
          emailId: email?.id,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Couldn’t import the payments. Try again.");
        return;
      }
      setNotice(`Imported ${result.added} ${result.added === 1 ? "payment" : "payments"}.${result.duplicates ? ` Skipped ${result.duplicates} already imported.` : ""}`);
      setOpen(false);
      if (email) onImported?.(email.id);
      router.refresh();
    } catch {
      setError("Couldn’t finish the import. Try again to save any remaining payments.");
    } finally {
      setPending(false);
    }
  }

  function select(index: number, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(index);
      else next.delete(index);
      return next;
    });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogTrigger render={<Button type="button" variant={email ? "outline" : "default"} size={email ? "sm" : "default"} disabled={disabled || !accounts.length} />}>
          {email ? <><ListChecksIcon aria-hidden="true" /> Review statement</> : <><FileUpIcon aria-hidden="true" /> Import bank PDF</>}
        </DialogTrigger>
        {open && (
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg" showCloseButton={!pending}>
            <DialogHeader className="pr-7">
              <DialogTitle>{preview ? "Review payments" : email ? `Review ${email.bank} statement` : "Import bank statement"}</DialogTitle>
              <DialogDescription>
                {preview ? displayDateRange(preview.from, preview.to) : "Choose the account and date range to read from your statement."}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={read} className={preview ? "hidden" : "grid gap-4"}>
              <div className="grid gap-1.5">
                <Label id="statement-account-label" htmlFor="statement-account">Bank account</Label>
                <Select items={options} value={accountId} onValueChange={setAccountId} disabled={pending}>
                  <SelectTrigger id="statement-account" aria-labelledby="statement-account-label" className="h-9 w-full">
                    <SelectValue placeholder="Choose a bank account" />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    {options.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="statement-from">From date</Label>
                  <Input id="statement-from" name="from" type="date" required disabled={pending} className="h-9" />
                </div>
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="statement-to">To date</Label>
                  <Input id="statement-to" name="to" type="date" required disabled={pending} className="h-9" />
                </div>
              </div>
              {email ? (
                <p className="break-all rounded-lg border px-3 py-2 text-xs text-muted-foreground">{email.filename}</p>
              ) : (
                <div className="grid gap-1.5">
                  <Label htmlFor="statement-file">Bank statement PDF</Label>
                  <Input id="statement-file" name="statement" type="file" accept=".pdf,application/pdf" required disabled={pending} className="h-9" />
                  <p className="text-xs text-muted-foreground">Choose a text-based PDF up to 10 MB.</p>
                </div>
              )}
              <details className="rounded-lg border px-3 py-2 text-xs">
                <summary className="w-fit cursor-pointer font-medium">PDF password and date format</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="statement-password">PDF password <span className="font-normal text-muted-foreground">(optional)</span></Label>
                    <Input id="statement-password" type="password" autoComplete="off" name="password" maxLength={256} disabled={pending} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label id="statement-date-order-label" htmlFor="statement-date-order">Numeric dates in PDF</Label>
                    <Select items={dateOrders} value={dateOrder} onValueChange={(value) => { if (value) setDateOrder(value); }} disabled={pending}>
                      <SelectTrigger id="statement-date-order" aria-labelledby="statement-date-order-label" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        {dateOrders.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </details>
              {!preview && error && <p role="alert" className="text-xs text-destructive">{error}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => changeOpen(false)} disabled={pending}>Cancel</Button>
                <Button type="submit" disabled={pending}>{pending ? "Reading PDF…" : "Preview payments"}</Button>
              </DialogFooter>
            </form>

            {preview && (
              <div className="grid gap-3">
                {preview.rows.length ? (
                  <>
                    <p className="text-xs text-muted-foreground">Uncheck any payment you want to leave out.</p>
                    <ul aria-label="Detected payments" className="max-h-[42dvh] overflow-y-auto rounded-lg border px-2 scrollbar-thin">
                      {preview.rows.map((row, index) => (
                        <li key={index} className="border-b last:border-b-0">
                          <label className="flex cursor-pointer items-center gap-3 px-2 py-2.5">
                            <Checkbox aria-label={"Import " + row.description} checked={selected.has(index)} disabled={pending} onCheckedChange={(checked) => select(index, checked)} />
                            <span className="min-w-0 flex-1 break-words text-sm">
                              {row.description}
                              <time dateTime={row.date} className="block text-xs text-muted-foreground">{row.date}</time>
                            </span>
                            <span className="shrink-0 font-medium tabular-nums">{displayAmount(row.amountMinor)}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-muted-foreground">
                      {selected.size} selected · <span className="font-semibold text-foreground tabular-nums">{displayAmount(total)}</span>
                    </p>
                  </>
                ) : <p className="text-sm text-muted-foreground">No outgoing payments found in this date range.</p>}
                {preview.unreadable > 0 && (
                  <p className="text-xs text-muted-foreground">{preview.unreadable} {preview.unreadable === 1 ? "row couldn’t" : "rows couldn’t"} be read reliably.</p>
                )}
                {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => { setPreview(null); setError(""); }} disabled={pending}>Back</Button>
                  <Button type="button" onClick={save} disabled={pending || !selected.size}>
                    {pending ? "Importing…" : "Import selected"}
                  </Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    </>
  );
}
