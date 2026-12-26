import { workspaceAction, workspaceCookie } from "@/lib/workspaces";
import { authJson, cookieOptions, currentUser, isSameOrigin } from "@/server/auth/http";
import { authRepository } from "@/server/auth/repository";
import { accessWorkspaceId, backfillAccess, endAccess } from "@/server/workspaces/access";
import { requestWorkspace } from "@/server/workspaces/http";
import { sendInvitation } from "@/server/workspaces/invitations";
import { workspaces } from "@/server/workspaces/repository";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  try {
    const user = await currentUser();
    if (!user) return authJson({ error: "Sign in to continue." }, 401);
    const input = workspaceAction.safeParse(await request.json().catch(() => null));
    if (!input.success) return authJson({ error: "Check the workspace details and try again." }, 400);
    const data = input.data;
    if (data.action === "rename") {
      await workspaces.renamePersonal(user.id, data.name);
      return authJson({ id: data.id, name: data.name });
    }
    if (data.action === "create") {
      if (!await workspaces.create(user.id, data.id, data.name)) {
        return authJson({ error: "Couldn’t create the workspace. Try again." }, 409);
      }
    } else {
      const workspace = await workspaces.get(user, data.id);
      if (!workspace) return authJson({ error: "You don’t have access to this workspace." }, 403);
      if (data.action === "default") {
        const current = await requestWorkspace(request);
        if (!current.ok) return current.response;
        await workspaces.setDefault(user.id, workspace.id);
        const response = authJson({ id: workspace.id });
        response.cookies.set(workspaceCookie, current.workspace.id, cookieOptions());
        return response;
      }
      const rosterId = accessWorkspaceId(workspace.id, user.id);
      if (data.action === "cancelInvite" || data.action === "removeMember") {
        if (workspace.role !== "owner" || data.email === user.email) {
          return authJson({ error: "You can’t change access for this person." }, 403);
        }
        await backfillAccess(rosterId);
        const changed = await endAccess(rosterId, data.email, data.action === "cancelInvite" ? "cancelled" : "removed");
        return changed ? authJson({ updated: true }) : authJson({ error: "Access has changed. Refresh the list and try again." }, 409);
      }
      if (data.action === "invite") {
        if (workspace.role !== "owner") return authJson({ error: "Only the workspace owner can invite people." }, 403);
        if (data.email === user.email) return authJson({ error: "You already belong to this workspace." }, 409);
        const account = await authRepository.getAccount(data.email);
        if (!account || account.disabled) {
          return authJson({ error: "Ask this person to create a Mai Balance account first, then invite them using their sign-in email." }, 404);
        }
        if (await workspaces.get(account, rosterId)) {
          return authJson({ error: "This person already has access to the workspace." }, 409);
        }
        if (!await sendInvitation(user, workspace, account)) {
          return authJson({ error: "This person already has access or a pending invitation." }, 409);
        }
        return authJson({ sent: true }, 201);
      }
    }
    const response = authJson({ id: data.id });
    response.cookies.set(workspaceCookie, data.id, cookieOptions());
    return response;
  } catch {
    return authJson({ error: "Couldn’t update the workspace. Try again." }, 500);
  }
}
