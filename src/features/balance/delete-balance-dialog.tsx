"use client";

import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { BalanceEntry, BankAccount } from "@/lib/balance";
import { displayAmount, displayDate } from "@/lib/format";

export function DeleteBalanceDialog({ account, entry, onClose }: {
  account: BankAccount;
  entry: BalanceEntry | null;
  onClose: () => void;
}) {
  const workspaceFetch = useWorkspaceFetch();
  const router = useRouter();
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function close() {
    setError("");
    onClose();
  }

  async function remove() {
    if (!entry || pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await workspaceFetch("/api/balance", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: account.id,
          date: entry.date,
          previousAmountMinor: entry.amountMinor,
        }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Couldn’t delete the balance. Try again.");
        if (response.status === 409 || response.status === 401) router.refresh();
        return;
      }

      setNotice(`Balance entry for ${displayDate(entry.date)} deleted.`);
      close();
      router.refresh();
    } catch {
      setError("Couldn’t delete the balance. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Dialog open={entry !== null} onOpenChange={(open) => { if (!open && !pending) close(); }}>
        {entry && (
          <DialogContent initialFocus={cancelButton} showCloseButton={!pending}>
            <DialogHeader>
              <DialogTitle>Delete balance entry?</DialogTitle>
              <DialogDescription>
                Remove the {displayAmount(entry.amountMinor)} balance for {account.name} on {displayDate(entry.date)}.
                This will update the chart and totals.
              </DialogDescription>
            </DialogHeader>
            {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
            <DialogFooter>
              <Button ref={cancelButton} type="button" variant="outline" onClick={close} disabled={pending}>Cancel</Button>
              <Button type="button" variant="destructive" onClick={remove} disabled={pending}>
                {pending ? "Deleting…" : "Delete entry"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
      <span role="status" className="sr-only">{notice}</span>
    </>
  );
}
