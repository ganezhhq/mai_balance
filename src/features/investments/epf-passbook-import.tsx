"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";
import { displayRupees } from "@/lib/investments";
import { maxStatementBytes } from "@/lib/payments";

type Preview = { employeeMinor: number; employerMinor: number; asOf: string | null };

export function EpfPassbookImport({ disabled, onUseBalance }: { disabled: boolean; onUseBalance: (minor: number) => void }) {
  const workspaceFetch = useWorkspaceFetch();
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(false);

  async function read() {
    const file = fileInput.current?.files?.[0];
    setError("");
    setPreview(null);
    setApplied(false);
    if (!file || file.size > maxStatementBytes) {
      setError("Choose an EPF passbook PDF up to 10 MB.");
      return;
    }
    const data = new FormData();
    data.set("passbook", file);
    setPending(true);
    try {
      const response = await workspaceFetch("/api/investments/epf/preview", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok) setError(result.error ?? "Couldn’t read the passbook.");
      else setPreview(result);
    } catch {
      setError("Couldn’t read the passbook. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Import EPF passbook</summary>
      <div className="mt-3 grid gap-2">
        <p className="text-xs text-muted-foreground">Download a PDF for one member account from the <a href="https://passbook.epfindia.gov.in/MemberPassBook/login" target="_blank" rel="noreferrer" className="underline underline-offset-2">EPFO Member Passbook portal</a>.</p>
        <Label htmlFor="epf-passbook">Passbook PDF</Label>
        <Input ref={fileInput} id="epf-passbook" type="file" accept=".pdf,application/pdf" disabled={pending || disabled} onChange={() => { setPreview(null); setApplied(false); setError(""); }} />
        <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={pending || disabled} onClick={() => void read()}>{pending ? "Reading PDF…" : "Preview EPF balance"}</Button>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        {preview && (
          <div className="grid gap-2 text-xs">
            <p>Employee {displayRupees(preview.employeeMinor)} + employer {displayRupees(preview.employerMinor)}. EPS pension is excluded.</p>
            {preview.asOf && <p>Closing date <time dateTime={preview.asOf}>{preview.asOf}</time></p>}
            <Button type="button" variant="secondary" size="sm" className="justify-self-start" disabled={applied || disabled} onClick={() => {
              onUseBalance(preview.employeeMinor + preview.employerMinor);
              setApplied(true);
            }}>{applied ? "Balance added to form" : `Use ${displayRupees(preview.employeeMinor + preview.employerMinor)} as current value`}</Button>
          </div>
        )}
      </div>
    </details>
  );
}
