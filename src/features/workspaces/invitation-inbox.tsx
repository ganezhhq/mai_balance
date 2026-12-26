"use client";

import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { displayDate } from "@/lib/format";
import type { IncomingInvitation } from "@/lib/workspaces";

export function InvitationInbox({ invitations }: { invitations: IncomingInvitation[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busy = pending || refreshing;

  function check() {
    refresh(() => router.refresh());
  }

  async function respond(invite: IncomingInvitation, action: "accept" | "decline") {
    if (busy) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const { workspaceId, invitationId } = invite;
      const response = await fetch("/api/workspaces/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, invitationId, action }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Couldn’t update this invitation. Try again.");
        if (response.status === 404) check();
        return;
      }
      if (action === "accept") window.location.replace("/workspace");
      else {
        setNotice(`Declined the invitation to ${invite.workspaceName}.`);
        check();
      }
    } catch {
      setError("Couldn’t update this invitation. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card id="workspace-invitations">
      <CardHeader className="flex items-center justify-between gap-2">
        <CardTitle>Received invitations{invitations.length ? ` (${invitations.length})` : ""}</CardTitle>
        <Button type="button" variant="ghost" size="icon" disabled={busy} onClick={check} aria-label="Refresh received invitations" title="Refresh received invitations">
          <RefreshCwIcon />
        </Button>
      </CardHeader>
      <CardContent>
        {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="mb-2 text-sm text-muted-foreground">{notice}</p>}
        {invitations.length ? (
          <ul aria-label="Received workspace invitations" className="divide-y rounded-lg border px-3">
            {invitations.map((invite) => (
              <li key={invite.invitationId} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{invite.workspaceName}</p>
                  <p className="text-xs text-muted-foreground">Expires {displayDate(invite.expiresAt * 1000)}</p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void respond(invite, "decline")} aria-label={`Decline invitation to ${invite.workspaceName}`}>Decline</Button>
                  <Button type="button" size="sm" disabled={busy} onClick={() => void respond(invite, "accept")} aria-label={`Accept invitation to ${invite.workspaceName}`}>Accept</Button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No pending invitations.</p>}
      </CardContent>
    </Card>
  );
}
