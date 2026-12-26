"use client";

import { RefreshCwIcon, UserPlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { displayDate } from "@/lib/format";
import type { WorkspacePerson } from "@/lib/workspaces";

const labels = {
  accepted: "Accepted",
  pending: "Pending",
  cancelled: "Cancelled",
  expired: "Expired",
  declined: "Declined",
  removed: "Removed",
};

export function WorkspacePeople({ workspaceId, people, onInvite, notice }: {
  workspaceId: string;
  people: WorkspacePerson[];
  onInvite: () => void;
  notice?: string;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<WorkspacePerson | null>(null);
  const [pending, setPending] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const removing = target?.status === "accepted";

  function confirm(person: WorkspacePerson | null) {
    setTarget(person);
    setError("");
    setFeedback("");
  }

  async function revoke() {
    if (!target || pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: removing ? "removeMember" : "cancelInvite", id: workspaceId, email: target.email }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Couldn’t update workspace access. Try again.");
        if (response.status === 409) refresh(() => router.refresh());
        return;
      }
      setFeedback(removing ? `Removed ${target.email} from this workspace.` : `Cancelled the invitation for ${target.email}.`);
      setTarget(null);
      refresh(() => router.refresh());
    } catch {
      setError("Couldn’t update workspace access. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>People and invitations</CardTitle>
          <CardDescription>Members can view and update financial records in this workspace.</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="icon" aria-label="Refresh people list" title="Refresh people list" disabled={refreshing} onClick={() => refresh(() => router.refresh())}><RefreshCwIcon /></Button>
          <Button type="button" variant="outline" onClick={onInvite}><UserPlusIcon /> Invite people</Button>
        </div>
      </CardHeader>
      <CardContent>
        {notice && <p role="status" className="mb-2 text-sm text-muted-foreground">{notice}</p>}
        {feedback && <p role="status" className="mb-2 text-sm text-muted-foreground">{feedback}</p>}
        {people.length ? (
          <ul aria-label="Workspace people" className="divide-y rounded-lg border px-3">
            {people.map((person) => (
              <li key={person.email} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  {person.name && <p className="break-words text-sm font-medium">{person.name}</p>}
                  <p className={person.name ? "break-all text-xs text-muted-foreground" : "break-all text-sm font-medium"}>{person.email}</p>
                  <p className="text-xs text-muted-foreground">
                    <span className={person.status === "accepted" ? "font-medium text-foreground" : undefined}>{labels[person.status]}</span>
                    {person.status === "pending" && person.expiresAt && ` · Expires ${displayDate(person.expiresAt * 1000)}`}
                  </p>
                </div>
                {person.status === "accepted" && (
                  <Button type="button" variant="outline" size="sm" aria-label={`Remove ${person.email}`} disabled={refreshing} onClick={() => confirm(person)}>Remove</Button>
                )}
                {person.status === "pending" && (
                  <Button type="button" variant="outline" size="sm" aria-label={`Cancel invitation for ${person.email}`} disabled={refreshing} onClick={() => confirm(person)}>Cancel invite</Button>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No invitations yet.</p>}
      </CardContent>
      <Dialog open={target !== null} onOpenChange={(open) => { if (!open && !pending) confirm(null); }}>
        {target && (
          <DialogContent showCloseButton={!pending}>
            <DialogHeader>
              <DialogTitle>{removing ? "Remove member?" : "Cancel invitation?"}</DialogTitle>
              <DialogDescription className="break-words">{removing
                ? `${target.email} will lose access to this workspace. Their edits will stay in the workspace.`
                : `The invitation will be withdrawn from ${target.email}’s inbox.`}</DialogDescription>
            </DialogHeader>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => confirm(null)}>Keep access</Button>
              <Button type="button" variant="destructive" disabled={pending} onClick={() => void revoke()}>
                {removing ? "Remove member" : "Cancel invitation"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </Card>
  );
}
