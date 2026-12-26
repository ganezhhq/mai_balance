import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { requireWorkspace } from "@/server/workspaces/http";
import { workspaceChoices } from "@/server/workspaces/choices";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, workspace } = await requireWorkspace();
  const { options, defaultId } = await workspaceChoices(user);

  return (
    <WorkspaceShell name={user.name} email={user.email} workspace={workspace} options={options} defaultId={defaultId}>
      {children}
    </WorkspaceShell>
  );
}
