"use client";

import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";

import { ArchiveIcon, ArchiveRestoreIcon, EllipsisIcon, LandmarkIcon, LayersIcon, PencilIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bankAccountHref, type BalanceEntry, type BankAccount, type BankAccountSummary } from "@/lib/balance";
import { BalanceDialog } from "./balance-dialog";
import { displayAmount, displayDate } from "@/lib/format";

type AccountAction = { kind: "add"; id: string } | { kind: "rename" | "archive" | "restore"; account: BankAccount };

const actionTitle = {
  add: "Add bank account",
  rename: "Rename bank account",
  archive: "Archive bank account",
  restore: "Restore bank account",
};

export function BankAccounts({ accounts, selected, total }: {
  accounts: BankAccountSummary[];
  selected?: BankAccount;
  total?: BalanceEntry;
}) {
  const workspaceFetch = useWorkspaceFetch();
  const router = useRouter();
  const [action, setAction] = useState<AccountAction | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busy = saving || refreshing;
  const active = accounts.filter((account) => !account.archived);
  const archived = accounts.filter((account) => account.archived);

  function open(next: AccountAction) {
    setError("");
    setNotice("");
    setAction(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    setSaving(true);
    setError("");

    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    const body = action.kind === "add"
      ? { id: action.id, name }
      : action.kind === "rename"
        ? { id: action.account.id, action: "rename", name }
        : { id: action.account.id, action: "archive", archived: action.kind === "archive" };

    try {
      const response = await workspaceFetch("/api/bank-accounts", {
        method: action.kind === "add" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Couldn’t save the bank account. Try again.");
        return;
      }
      const account: BankAccount = result.account;
      setAction(null);
      setNotice(action.kind === "archive" ? `${account.name} archived.` : `${account.name} saved.`);
      refresh(() => {
        if (action.kind === "add") router.push(bankAccountHref(account.id));
        else router.refresh();
      });
    } catch {
      setError("Couldn’t save the bank account. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Balance</h1>
          <p className="text-sm text-muted-foreground">Track your bank accounts and their balances over time.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={active.length ? "outline" : "default"} onClick={() => open({ kind: "add", id: crypto.randomUUID() })} disabled={busy}>
            <PlusIcon aria-hidden="true" /> Add bank account
          </Button>
          {active.length > 0 && <BalanceDialog mode="log" accounts={active} selected={selected} disabled={busy} />}
        </div>
      </div>

      <section aria-labelledby="bank-accounts-title" className="mb-5 space-y-3">
        <h2 id="bank-accounts-title" className="text-sm font-semibold">Bank accounts</h2>
        {accounts.length === 0 && (
          <p className="rounded-xl border border-dashed bg-muted/25 px-4 py-6 text-sm text-muted-foreground">
            Add your first bank account to start logging balances.
          </p>
        )}
        <AccountLinks accounts={active} selected={selected} busy={busy} showTotal={accounts.length > 0} total={total} />
        {archived.length > 0 && (
          <details key={selected?.archived ? "archived-selected" : "active-selected"} open={selected?.archived || undefined} className="text-sm">
            <summary className="mb-2 w-fit cursor-pointer rounded text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring">
              Archived accounts ({archived.length})
            </summary>
            <AccountLinks accounts={archived} selected={selected} busy={busy} />
          </details>
        )}
      </section>

      {selected && (
        <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
          <h2 className="min-w-0 break-words text-base font-semibold tracking-tight">{selected.name}</h2>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button type="button" variant="outline" size="sm" disabled={busy} />}
            >
              <EllipsisIcon aria-hidden="true" /> Manage account
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => open({ kind: "rename", account: selected })}>
                <PencilIcon aria-hidden="true" /> Rename account
              </DropdownMenuItem>
              {selected.archived ? (
                <DropdownMenuItem onClick={() => open({ kind: "restore", account: selected })}>
                  <ArchiveRestoreIcon aria-hidden="true" /> Restore account
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={() => open({ kind: "archive", account: selected })}>
                  <ArchiveIcon aria-hidden="true" /> Archive account
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      <p role="status" className="sr-only">{notice}</p>
      <Dialog open={action !== null} onOpenChange={(show) => { if (!show && !saving) setAction(null); }}>
        {action && (
          <DialogContent key={action.kind} showCloseButton={!saving}>
            <DialogHeader>
              <DialogTitle>{actionTitle[action.kind]}</DialogTitle>
              {action.kind === "archive" && <DialogDescription>{action.account.name} will move to Archived accounts. Its balance history stays available.</DialogDescription>}
              {action.kind === "restore" && <DialogDescription>Restore {action.account.name} to log and edit balances again.</DialogDescription>}
            </DialogHeader>
            <form method="post" onSubmit={save} className="grid gap-4">
              {(action.kind === "add" || action.kind === "rename") && (
                <div className="grid gap-1.5">
                  <Label htmlFor="bank-account-name">Account name</Label>
                  <Input
                    id="bank-account-name"
                    name="name"
                    placeholder="e.g. Everyday savings"
                    defaultValue={action.kind === "rename" ? action.account.name : ""}
                    maxLength={60}
                    required
                    disabled={saving}
                    className="h-9"
                  />
                </div>
              )}
              {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAction(null)} disabled={saving}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : action.kind === "rename" ? "Save name" : actionTitle[action.kind]}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function AccountLinks({ accounts, selected, busy, showTotal = false, total }: {
  accounts: BankAccountSummary[];
  selected?: BankAccount;
  busy: boolean;
  showTotal?: boolean;
  total?: BalanceEntry;
}) {
  if (!showTotal && !accounts.length) return null;

  return (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {showTotal && (
        <Link
          href="/balance"
          aria-current={!selected ? "page" : undefined}
          aria-disabled={busy || undefined}
          onClick={(event) => { if (busy) event.preventDefault(); }}
          className={cn(
            "flex min-w-0 items-start gap-3 rounded-xl border bg-card p-3 outline-none transition-colors hover:border-ring/60 focus-visible:ring-2 focus-visible:ring-ring",
            !selected && "border-brand/50 bg-brand-soft/35",
          )}
        >
          <span className="rounded-lg bg-muted p-2 text-brand"><LayersIcon className="size-4" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">All accounts</span>
            <span className="block text-xs text-muted-foreground">Active account total</span>
          </span>
          {total && <span className="shrink-0 text-sm font-semibold tabular-nums">{displayAmount(total.amountMinor)}</span>}
        </Link>
      )}
      {accounts.map((account) => {
        const isSelected = account.id === selected?.id;
        return (
          <Link
            key={account.id}
            href={bankAccountHref(account.id)}
            aria-current={isSelected ? "page" : undefined}
            aria-disabled={busy || undefined}
            onClick={(event) => { if (busy) event.preventDefault(); }}
            className={cn(
              "flex min-w-0 items-start gap-3 rounded-xl border bg-card p-3 text-left outline-none transition-colors hover:border-ring/60 focus-visible:ring-2 focus-visible:ring-ring",
              isSelected && "border-brand/50 bg-brand-soft/35",
            )}
          >
            <span className="rounded-lg bg-muted p-2 text-brand"><LandmarkIcon className="size-4" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium" title={account.name}>{account.name}</span>
              <span className="block text-xs text-muted-foreground">
                {account.latest ? displayDate(account.latest.date) : "No balance logged"}
              </span>
            </span>
            {account.latest && (
              <span className="shrink-0 text-sm font-semibold tabular-nums">{displayAmount(account.latest.amountMinor)}</span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
