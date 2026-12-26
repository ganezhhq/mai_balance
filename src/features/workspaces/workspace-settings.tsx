"use client";

import { PencilIcon, PlusIcon, StarIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { workspaceNameLimit, type IncomingInvitation, type Workspace, type WorkspacePerson } from "@/lib/workspaces";
import { InvitationInbox } from "./invitation-inbox";
import { WorkspacePeople } from "./workspace-people";

type WorkspaceDialog = "create" | "invite" | "rename";

const dialogCopy = {
  create: { title: "Create workspace", description: "Start a separate workspace that you can share with others.", submit: "Create workspace" },
  invite: { title: "Invite someone", description: "Enter their Mai Balance sign-in email. They’ll see the invitation in their Workspace page for seven days.", submit: "Send invitation" },
  rename: { title: "Rename workspace", description: "This name appears in your workspace switcher.", submit: "Save name" },
};

export function WorkspaceSettings({ workspace, personal, options, defaultId, people, invitations, children }: {
  workspace: Workspace;
  personal: boolean;
  options: Workspace[];
  defaultId: string;
  people?: WorkspacePerson[];
  invitations: IncomingInvitation[];
  children: ReactNode;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<WorkspaceDialog | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteNotice, setInviteNotice] = useState("");
  const [refreshing, refresh] = useTransition();
  const creation = useRef<{ name: string; id: string } | null>(null);

  function open(next: WorkspaceDialog | null) {
    if (pending || refreshing) return;
    setError("");
    setNotice("");
    if (next === "invite") setInviteNotice("");
    setDialog(next);
  }

  async function submit(action: WorkspaceDialog | "default", values: { id: string; name?: string; email?: string }) {
    if (pending || refreshing) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...values }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Couldn’t update the workspace. Try again.");
        return;
      }
      if (action === "create") window.location.replace("/workspace");
      if (action === "invite") {
        setDialog(null);
        setInviteNotice(`Invitation sent to ${values.email} in Mai Balance.`);
        router.refresh();
      }
      if (action === "default") {
        setNotice("Default workspace updated.");
        refresh(() => router.refresh());
      }
      if (action === "rename") {
        setDialog(null);
        router.refresh();
      }
    } catch {
      setError("Couldn’t update the workspace. Try again.");
    } finally {
      setPending(false);
    }
  }

  function handleDialog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (dialog === "create") {
      const name = String(data.get("name")).trim();
      if (name !== creation.current?.name) creation.current = { name, id: crypto.randomUUID() };
      if (creation.current) void submit("create", creation.current);
    }
    if (dialog === "invite") void submit("invite", { id: workspace.id, email: String(data.get("email")) });
    if (dialog === "rename") void submit("rename", { id: workspace.id, name: String(data.get("name")) });
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="break-words text-xl font-semibold tracking-tight sm:text-2xl">{workspace.name}</h1>
          <p className="text-sm text-muted-foreground">{workspace.role === "owner" ? "Workspace owner" : "Workspace member"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {personal && <Button type="button" variant="outline" onClick={() => open("rename")}><PencilIcon /> Rename workspace</Button>}
          <Button type="button" onClick={() => open("create")}><PlusIcon /> New workspace</Button>
        </div>
      </div>
      {children}
      <Card>
        <CardHeader>
          <CardTitle>Your workspaces</CardTitle>
          <CardDescription>Choose which workspace opens when you sign in.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul aria-label="Your workspaces" className="divide-y rounded-lg border px-3">
            {options.map(({ id, name, role }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{name}</p>
                  <p className="text-xs text-muted-foreground">
                    {role === "owner" ? "Owner" : "Member"}{id === workspace.id && " · Current workspace"}
                  </p>
                </div>
                {id === defaultId ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 text-sm font-medium text-muted-foreground">
                    <StarIcon aria-hidden="true" className="size-4 text-brand" /> Default
                  </span>
                ) : (
                  <Button type="button" variant="outline" size="sm" aria-label={`Make ${name} default`} disabled={pending || refreshing} onClick={() => void submit("default", { id })}>
                    Make default
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {!dialog && notice && <p role="status" className="mt-2 text-sm text-muted-foreground">{notice}</p>}
          {!dialog && error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
      <InvitationInbox invitations={invitations} />
      {people && (
        <WorkspacePeople workspaceId={workspace.id} people={people} onInvite={() => open("invite")} notice={inviteNotice} />
      )}
      <Dialog open={dialog !== null} onOpenChange={(show) => { if (!show) open(null); }}>
        {dialog && (
          <DialogContent showCloseButton={!pending}>
            <DialogHeader>
              <DialogTitle>{dialogCopy[dialog].title}</DialogTitle>
              <DialogDescription>{dialogCopy[dialog].description}</DialogDescription>
            </DialogHeader>
              <form method="post" onSubmit={handleDialog} className="grid gap-4">
                <div className="grid gap-1.5">
                  {dialog === "invite" ? (
                    <><Label htmlFor="workspace-invite-email">Email address</Label><Input id="workspace-invite-email" name="email" type="email" required maxLength={254} disabled={pending} /></>
                  ) : (
                    <><Label htmlFor="workspace-name">Workspace name</Label><Input id="workspace-name" name="name" defaultValue={dialog === "rename" ? workspace.name : undefined} required maxLength={workspaceNameLimit} disabled={pending} /></>
                  )}
                </div>
                {dialog === "invite" && personal && <p className="text-xs text-muted-foreground">Members can view and edit existing financial records. Your statement inbox stays private.</p>}
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <DialogFooter>
                  <Button type="button" variant="outline" disabled={pending} onClick={() => open(null)}>Cancel</Button>
                  <Button type="submit" disabled={pending}>{dialogCopy[dialog].submit}</Button>
                </DialogFooter>
              </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
