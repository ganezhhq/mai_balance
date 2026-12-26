"use client";

import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";

import { MailIcon, RefreshCwIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BankAccount } from "@/lib/balance";
import { displayDate } from "@/lib/format";
import type { StatementEmail } from "@/lib/payments";
import { StatementImport } from "./statement-import";

export function StatementInbox({ accounts, enabled, disabled }: {
  accounts: BankAccount[];
  enabled: boolean;
  disabled: boolean;
}) {
  const workspaceFetch = useWorkspaceFetch();
  const [statements, setStatements] = useState<StatementEmail[]>([]);
  const [checkedAt, setCheckedAt] = useState<number>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [limit, setLimit] = useState(5);
  const request = useRef<AbortController | null>(null);
  const justReviewed = useRef(new Set<string>());

  const check = useCallback(async (refresh = false) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    try {
      const response = await workspaceFetch("/api/payments/email" + (refresh ? "?refresh" : ""), { signal: controller.signal });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Couldn’t check statement emails.");
        return;
      }
      setStatements((result.statements as StatementEmail[]).map((statement) =>
        justReviewed.current.has(statement.id) ? { ...statement, reviewed: true } : statement,
      ));
      setCheckedAt(result.checkedAt);
    } catch {
      if (!controller.signal.aborted) setError("Couldn’t check statement emails. Try again.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }, [workspaceFetch]);

  useEffect(() => {
    if (!enabled) return;
    const initial = window.setTimeout(() => void check(), 0);
    const timer = window.setInterval(() => {
      if (!document.hidden) void check();
    }, 5 * 60_000);
    const onVisible = () => {
      if (!document.hidden) void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      request.current?.abort();
      request.current = null;
    };
  }, [check, enabled]);

  function markReviewed(id: string) {
    justReviewed.current.add(id);
    setStatements((current) => current.map((statement) => statement.id === id ? { ...statement, reviewed: true } : statement));
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2"><MailIcon aria-hidden="true" className="size-4 text-brand" /> Statement inbox</CardTitle>
          <CardDescription>{enabled ? "Review statement PDFs received from Axis Bank and SBI." : "Connect a statement mailbox in the server settings to receive Axis Bank and SBI PDFs here."}</CardDescription>
        </div>
        {enabled && <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void check(true)}>
          <RefreshCwIcon aria-hidden="true" /> {pending ? "Checking…" : "Check now"}
        </Button>}
      </CardHeader>
      {enabled && (
        <CardContent className="grid gap-2">
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {!accounts.length && <p className="text-sm text-muted-foreground">Add an active bank account to review a statement.</p>}
          {statements.length > 0 && (
            <ul className="divide-y rounded-lg border px-3">
              {statements.slice(0, limit).map((statement) => (
                <li key={statement.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{statement.bank} <span className="font-normal text-muted-foreground">· {displayDate(statement.receivedAt)} · {statement.reviewed ? "Reviewed" : "Ready to review"}</span></p>
                    <p className="break-all text-xs text-muted-foreground">{statement.filename}</p>
                  </div>
                  <StatementImport accounts={accounts} email={statement} disabled={disabled} onImported={markReviewed} />
                </li>
              ))}
            </ul>
          )}
          {checkedAt && !statements.length && !error && <p className="text-sm text-muted-foreground">No statement PDFs found in the last 90 days.</p>}
          {statements.length > limit && <Button type="button" size="sm" variant="outline" className="justify-self-start" onClick={() => setLimit(limit + 5)}>Show more statements</Button>}
        </CardContent>
      )}
    </Card>
  );
}
