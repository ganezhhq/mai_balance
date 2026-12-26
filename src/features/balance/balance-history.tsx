"use client";

import { ArrowDownRightIcon, ArrowUpRightIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { BalanceEntry, BankAccount } from "@/lib/balance";
import { BalanceDialog } from "./balance-dialog";
import { balanceCsv, type BalanceHistoryEntry } from "./balance-period";
import { DeleteBalanceDialog } from "./delete-balance-dialog";
import { displayAmount, displayChange, displayDate } from "@/lib/format";

const entriesPerPage = 10;

export function BalanceHistory({ account, entries }: { account?: BankAccount; entries: BalanceHistoryEntry[] }) {
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<BalanceEntry | null>(null);
  const [deleting, setDeleting] = useState<BalanceEntry | null>(null);
  const canEdit = account !== undefined && !account.archived;
  if (!entries.length) return null;

  const pages = Math.ceil(entries.length / entriesPerPage);
  const currentPage = Math.min(page, pages - 1);
  const start = currentPage * entriesPerPage;
  const end = Math.min(start + entriesPerPage, entries.length);
  const historyTitle = account ? "Balance history" : "Total balance history";

  function downloadCsv() {
    const accountName = account
      ? account.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "account"
      : "all-accounts";
    const url = URL.createObjectURL(new Blob([balanceCsv(entries)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `mai-balance-${accountName}-${entries.at(-1)?.date}-to-${entries[0].date}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{historyTitle}</CardTitle>
        <Button type="button" variant="outline" size="sm" onClick={downloadCsv}>
          <DownloadIcon aria-hidden="true" /> Export CSV
        </Button>
      </CardHeader>
      <CardContent>
        <Table aria-label={historyTitle}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Date</TableHead>
              <TableHead scope="col" className="text-right">{account ? "Recorded balance" : "Total balance"}</TableHead>
              <TableHead scope="col" className="text-right">Change</TableHead>
              {canEdit && <TableHead scope="col" className="w-16"><span className="sr-only">Entry actions</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.slice(start, end).map((entry) => (
              <TableRow key={entry.date}>
                <TableCell><time dateTime={entry.date}>{displayDate(entry.date)}</time></TableCell>
                <TableCell className="text-right font-medium tabular-nums">{displayAmount(entry.amountMinor)}</TableCell>
                <TableCell className="text-right">
                  {entry.change === null ? <span className="text-muted-foreground">—</span> : <Change amount={entry.change} />}
                </TableCell>
                {canEdit && (
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={"Edit balance for " + displayDate(entry.date)}
                      aria-haspopup="dialog"
                      title="Edit balance entry"
                      onClick={() => setEditing(entry)}
                    >
                      <PencilIcon aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={"Delete balance for " + displayDate(entry.date)}
                      aria-haspopup="dialog"
                      title="Delete balance entry"
                      onClick={() => setDeleting(entry)}
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {pages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <p role="status" className="text-xs text-muted-foreground tabular-nums">{start + 1}–{end} of {entries.length} entries</p>
            <div className="flex gap-1.5">
              <Button type="button" variant="outline" size="icon-sm" aria-label="Previous history page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
                <ChevronLeftIcon aria-hidden="true" />
              </Button>
              <Button type="button" variant="outline" size="icon-sm" aria-label="Next history page" disabled={currentPage === pages - 1} onClick={() => setPage(currentPage + 1)}>
                <ChevronRightIcon aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
      {canEdit && (
        <>
          <BalanceDialog mode="edit" account={account} entry={editing} onClose={() => setEditing(null)} />
          <DeleteBalanceDialog account={account} entry={deleting} onClose={() => setDeleting(null)} />
        </>
      )}
    </Card>
  );
}

function Change({ amount }: { amount: number }) {
  const Icon = amount > 0 ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <span className={cn(
      "inline-flex items-center gap-0.5 font-medium tabular-nums",
      amount > 0 ? "text-primary" : amount < 0 ? "text-destructive" : "text-muted-foreground",
    )}>
      {amount !== 0 && <Icon aria-hidden="true" className="size-3.5" />}
      {displayChange(amount)}
    </span>
  );
}
