import { z } from "zod";

export const personalWorkspaceId = "personal";
export const namedWorkspacePrefix = "named:";
export const workspaceCookie = "mai_balance_workspace";
export const workspaceHeader = "X-Mai-Workspace";
export const workspaceId = z.union([z.literal(personalWorkspaceId), z.uuid(), z.templateLiteral([namedWorkspacePrefix, z.uuid()])]);
export const workspaceEmail = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const workspaceNameLimit = 80;
const workspaceName = z.string().trim().min(1).max(workspaceNameLimit);
export const workspaceAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), id: z.uuid(), name: workspaceName }),
  z.object({ action: z.literal("rename"), id: z.literal(personalWorkspaceId), name: workspaceName }),
  z.object({ action: z.literal("switch"), id: workspaceId }),
  z.object({ action: z.literal("default"), id: workspaceId }),
  z.object({ action: z.literal("invite"), id: workspaceId, email: workspaceEmail }),
  z.object({ action: z.enum(["cancelInvite", "removeMember"]), id: workspaceId, email: workspaceEmail }),
]);

export type Workspace = { id: string; name: string; role: "owner" | "member" };
export type WorkspacePerson = {
  email: string;
  name?: string;
  status: "pending" | "accepted" | "expired" | "cancelled" | "removed" | "declined";
  expiresAt?: number;
};

export type IncomingInvitation = {
  workspaceId: string;
  workspaceName: string;
  invitationId: string;
  expiresAt: number;
};
