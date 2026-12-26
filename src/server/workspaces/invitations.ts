import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, ScanCommand, type ScanCommandOutput } from "@aws-sdk/lib-dynamodb";
import { personalWorkspaceId, type IncomingInvitation, type Workspace } from "@/lib/workspaces";
import type { User } from "../auth/repository";
import { database } from "../db";
import { listUserItems, userPartition } from "../user-items";
import { accessWorkspaceId, adoptLegacyInvite, getAccess, recordInvitation, respondToAccess } from "./access";
import { workspaces } from "./repository";

const prefix = "WORKSPACE_INBOX#";
const legacyPrefix = "WORKSPACE_INVITE#";
const now = () => Math.floor(Date.now() / 1000);
const indexKey = (userId: string, workspaceId: string) => ({ PK: userPartition(userId), SK: prefix + workspaceId });

async function indexInvitation(userId: string, workspaceId: string, initialName: string) {
  const { client, table } = database();
  await client.send(new PutCommand({ TableName: table, Item: { ...indexKey(userId, workspaceId), workspaceId, initialName } }));
}

export async function sendInvitation(owner: User, workspace: Workspace, recipient: User) {
  const workspaceId = accessWorkspaceId(workspace.id, owner.id);
  // The inbox index is discoverable only to this account. Access still depends on the roster entry.
  await indexInvitation(recipient.id, workspaceId, workspace.name);
  return recordInvitation(workspaceId, recipient, randomUUID(), now() + 7 * 86400);
}

async function importLegacyInvitations(user: User) {
  const { client, table } = database();
  const marker = { PK: userPartition(user.id), SK: "WORKSPACE_INBOX_IMPORTED" };
  if ((await client.send(new GetCommand({ TableName: table, Key: marker, ConsistentRead: true }))).Item) return;

  const invitations: Array<{ id: string; name: string; hash: string; expiresAt: number; managed: boolean }> = [];
  let cursor: ScanCommandOutput["LastEvaluatedKey"];
  do {
    const page: ScanCommandOutput = await client.send(new ScanCommand({
      TableName: table,
      ConsistentRead: true,
      ExclusiveStartKey: cursor,
      ProjectionExpression: "PK, workspaceId, namedOwner, #ttl, managed",
      FilterExpression: "begins_with(PK, :prefix) AND SK = :kind AND email = :email AND allowSignup = :signup AND #ttl > :time",
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ExpressionAttributeValues: {
        ":prefix": legacyPrefix, ":kind": "INVITATION", ":email": user.email, ":signup": false, ":time": now(),
      },
    }));
    for (const item of page.Items ?? []) {
      if (item.workspaceId === personalWorkspaceId && !item.namedOwner?.id) continue;
      invitations.push({
        id: accessWorkspaceId(item.workspaceId, item.namedOwner?.id),
        name: item.namedOwner?.name ?? "",
        hash: item.PK.slice(legacyPrefix.length),
        expiresAt: item.ttl,
        managed: item.managed === true,
      });
    }
    cursor = page.LastEvaluatedKey;
  } while (cursor);

  for (const invite of invitations.sort((a, b) => b.expiresAt - a.expiresAt)) {
    if (await workspaces.get(user, invite.id)) continue;
    const profile = await workspaces.invitationProfile(invite.id, invite.name);
    if (!profile) continue;
    await indexInvitation(user.id, invite.id, profile.name);
    await adoptLegacyInvite(invite.id, user, randomUUID(), invite.hash, invite.expiresAt, invite.managed);
  }
  await client.send(new PutCommand({ TableName: table, Item: marker }));
}

export async function incomingInvitations(user: User) {
  await importLegacyInvitations(user);
  const invites: IncomingInvitation[] = [];
  for await (const item of listUserItems(user.id, prefix)) {
    const { workspaceId, initialName } = item;
    const entry = await getAccess(workspaceId, user.email);
    if (entry?.recipientId !== user.id || entry.status !== "pending" || !entry.invitationId || !entry.expiresAt || entry.expiresAt <= now()) continue;
    const profile = await workspaces.invitationProfile(workspaceId, initialName);
    if (profile) invites.push({ workspaceId, workspaceName: profile.name, invitationId: entry.invitationId, expiresAt: entry.expiresAt });
  }
  return invites.sort((a, b) => b.expiresAt - a.expiresAt || a.workspaceName.localeCompare(b.workspaceName));
}

export async function respondToInvitation(user: User, workspaceId: string, invitationId: string, action: "accept" | "decline") {
  const { client, table } = database();
  const indexed = await client.send(new GetCommand({ TableName: table, Key: indexKey(user.id, workspaceId), ConsistentRead: true }));
  if (!indexed.Item) return false;
  const entry = await getAccess(workspaceId, user.email);
  if (entry?.recipientId !== user.id || entry.invitationId !== invitationId) return false;
  if (action === "accept") {
    const profile = await workspaces.invitationProfile(workspaceId, indexed.Item.initialName);
    if (!profile || profile.ownerId === user.id || (entry.status !== "pending" && entry.status !== "accepted")) return false;
    // Membership is usable only after the conditional acceptance succeeds.
    await workspaces.addMembership(user.id, profile);
  }
  return respondToAccess(workspaceId, user, invitationId, action);
}
