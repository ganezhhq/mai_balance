"use client";

import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";

import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { balanceInput, type BalanceEntry, type BankAccount } from "@/lib/balance";
import { displayDate, todayInBrowser } from "@/lib/format";

type BalanceDialogProps =
  | { mode: "log"; accounts: BankAccount[]; selected?: BankAccount; disabled: boolean }
  | { mode: "edit"; account: BankAccount; entry: BalanceEntry | null; onClose: () => void };

export function BalanceDialog(props: BalanceDialogProps) {
  const workspaceFetch = useWorkspaceFetch();
  const router = useRouter();
  const id = useId();
  const [logging, setLogging] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const entry = props.mode === "edit" ? props.entry : null;
  const open = props.mode === "edit" ? entry !== null : logging;
  const account = props.mode === "edit" ? props.account : props.accounts.find(({ id }) => id === chosen);
  const options = props.mode === "log" ? props.accounts.map(({ id, name }) => ({ value: id, label: name })) : [];

  function close() {
    setError("");
    if (props.mode === "edit") props.onClose();
    else setLogging(false);
  }

  function changeOpen(show: boolean) {
    if (!show) {
      if (!pending) close();
      return;
    }
    if (props.mode !== "log") return;
    const initial = props.accounts.find(({ id }) => id === props.selected?.id)
      ?? (props.accounts.length === 1 ? props.accounts[0] : undefined);
    setChosen(initial?.id ?? null);
    setNotice("");
    setLogging(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    setNotice("");
    if (!account) {
      setError("Choose a bank account.");
      return;
    }

    const fields = new FormData(event.currentTarget);
    const data = { accountId: account.id, date: entry?.date ?? fields.get("date"), amount: fields.get("amount") };
    const input = balanceInput.safeParse(data);
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? "Check the balance entry.");
      return;
    }

    setPending(true);
    try {
      const response = await workspaceFetch("/api/balance", {
        method: entry ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry ? { ...data, previousAmountMinor: entry.amountMinor } : data),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Couldn’t save the balance. Try again.");
        if (response.status === 409 || response.status === 401) router.refresh();
        return;
      }
      setNotice(`Balance saved for ${account.name} on ${displayDate(input.data.date)}.`);
      close();
      router.refresh();
    } catch {
      setError("Couldn’t save the balance. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={changeOpen}>
        {props.mode === "log" && (
          <DialogTrigger render={<Button type="button" disabled={props.disabled} />}>
            <PlusIcon aria-hidden="true" /> Log balance
          </DialogTrigger>
        )}
        {open && (
          <DialogContent showCloseButton={!pending}>
            <DialogHeader>
              <DialogTitle>{entry ? "Edit balance" : "Log balance"}</DialogTitle>
              <DialogDescription>
                {entry && account
                  ? `${account.name} · ${displayDate(entry.date)}`
                  : "Choose an account and enter its bank balance for the date shown."}
              </DialogDescription>
            </DialogHeader>
            <form method="post" onSubmit={submit} className="grid gap-4">
              {props.mode === "log" && (
                <div className="grid gap-1.5">
                  <Label id={`${id}-account-label`} htmlFor={`${id}-account`}>Bank account</Label>
                  <Select items={options} value={chosen} onValueChange={setChosen} disabled={pending}>
                    <SelectTrigger id={`${id}-account`} aria-labelledby={`${id}-account-label`} className="h-9 w-full min-w-0">
                      <SelectValue placeholder="Choose a bank account" />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      {options.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className={entry ? "grid gap-3" : "grid grid-cols-2 gap-3"}>
                {!entry && (
                  <div className="grid min-w-0 gap-1.5">
                    <Label htmlFor={`${id}-date`}>Date</Label>
                    <Input id={`${id}-date`} type="date" name="date" defaultValue={todayInBrowser()} required disabled={pending} className="h-9" />
                  </div>
                )}
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor={`${id}-amount`}>Bank balance</Label>
                  <Input id={`${id}-amount`} type="number" name="amount" inputMode="decimal" step="0.01" placeholder="0.00" defaultValue={entry ? (entry.amountMinor / 100).toFixed(2) : ""} required disabled={pending} className="h-9 tabular-nums" />
                </div>
              </div>
              {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={close} disabled={pending}>Cancel</Button>
                <Button type="submit" disabled={pending}>{pending ? "Saving…" : entry ? "Save changes" : "Save balance"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
      <span role="status" className="sr-only">{notice}</span>
    </>
  );
}
