import type { Metadata } from "next";
import { WorkspaceOverview } from "@/features/workspaces/workspace-overview";
import { WorkspaceSettings } from "@/features/workspaces/workspace-settings";
import { accessWorkspaceId, listPeople } from "@/server/workspaces/access";
import { workspaceChoices } from "@/server/workspaces/choices";
import { incomingInvitations } from "@/server/workspaces/invitations";
import { requireWorkspace } from "@/server/workspaces/http";

export const metadata: Metadata = { title: "Workspace" };

export default async function WorkspacePage() {
  const { user, workspace, personal, scope } = await requireWorkspace();
  const [{ options, defaultId }, people, invitations] = await Promise.all([
    workspaceChoices(user),
    workspace.role === "owner" ? listPeople(accessWorkspaceId(workspace.id, user.id)) : undefined,
    incomingInvitations(user),
  ]);
  return (
    <WorkspaceSettings workspace={workspace} personal={personal} options={options} defaultId={defaultId} people={people} invitations={invitations}>
      <WorkspaceOverview scope={scope} />
    </WorkspaceSettings>
  );
}
