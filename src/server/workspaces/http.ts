import { cache } from "react";
import { cookies } from "next/headers";
import { namedWorkspacePrefix, personalWorkspaceId, workspaceCookie, workspaceHeader, workspaceId, type Workspace } from "@/lib/workspaces";
import { authJson, currentUser, requireUser } from "../auth/http";
import type { User } from "../auth/repository";
import { workspaces } from "./repository";

const activeWorkspace = cache(async (user: User) => {
  const cookie = workspaceId.safeParse((await cookies()).get(workspaceCookie)?.value);
  if (cookie.success) {
    const selected = await workspaces.get(user, cookie.data);
    if (selected) return selected;
  }
  return await workspaces.get(user, await workspaces.defaultId(user.id)) ?? workspaces.personal(user);
});

function context(user: User, workspace: Workspace) {
  const personal = workspace.id === personalWorkspaceId;
  let scope = `workspace:${workspace.id}`;
  if (personal) scope = user.id;
  // The owner and invited members use the same existing records.
  if (workspace.id.startsWith(namedWorkspacePrefix)) scope = workspace.id.slice(namedWorkspacePrefix.length);
  return { user, workspace, personal, scope };
}

export async function requireWorkspace() {
  const user = await requireUser();
  return context(user, await activeWorkspace(user));
}

export async function requestWorkspace(request: Request) {
  const user = await currentUser();
  if (!user) return { ok: false as const, response: authJson({ error: "Sign in to continue." }, 401) };
  const workspace = await activeWorkspace(user);
  const header = request.headers.get(workspaceHeader);
  if (header !== null && header !== workspace.id) {
    return { ok: false as const, response: authJson({ error: "The active workspace changed. Refresh the page and try again." }, 409) };
  }
  return { ok: true as const, ...context(user, workspace) };
}
