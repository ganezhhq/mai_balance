import { GetCommand, PutCommand, ScanCommand, UpdateCommand, type ScanCommandOutput } from "@aws-sdk/lib-dynamodb";
import { namedWorkspacePrefix, personalWorkspaceId, type WorkspacePerson } from "@/lib/workspaces";
import type { User } from "../auth/repository";
import { database, isConditionFailure } from "../db";
import { listPartitionItems } from "../user-items";

export type WorkspaceAccess = Omit<WorkspacePerson, "status"> & {
  status: Exclude<WorkspacePerson["status"], "expired">;
  userId?: string;
  invitationId?: string;
  recipientId?: string;
};

const now = () => Math.floor(Date.now() / 1000);
const partition = (id: string) => `WORKSPACE_ACCESS#${id}`;
const prefix = "PERSON#";
const key = (id: string, email: string) => ({ PK: partition(id), SK: prefix + email });

export function accessWorkspaceId(id: string, ownerId: string) {
  return id === personalWorkspaceId ? namedWorkspacePrefix + ownerId : id;
}

export async function getAccess(id: string, email: string) {
  const { client, table } = database();
  const result = await client.send(new GetCommand({ TableName: table, Key: key(id, email), ConsistentRead: true }));
  return result.Item as WorkspaceAccess | undefined;
}

export async function recordInvitation(id: string, recipient: User, invitationId: string, expiresAt: number) {
  const { client, table } = database();
  try {
    await client.send(new PutCommand({
      TableName: table,
      Item: {
        ...key(id, recipient.email), email: recipient.email, name: recipient.name,
        recipientId: recipient.id, invitationId, expiresAt, status: "pending",
      },
      ConditionExpression: "attribute_not_exists(PK) OR (#status <> :accepted AND (#status <> :pending OR expiresAt <= :time OR attribute_not_exists(recipientId)))",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: { ":accepted": "accepted", ":pending": "pending", ":time": now() },
    }));
    return true;
  } catch (error) {
    if (!isConditionFailure(error)) throw error;
    return false;
  }
}

export async function respondToAccess(id: string, user: User, invitationId: string, action: "accept" | "decline") {
  const next = action === "accept" ? "accepted" : "declined";
  const { client, table } = database();
  try {
    await client.send(new UpdateCommand({
      TableName: table,
      Key: key(id, user.email),
      UpdateExpression: "SET #status = :next, #name = :name, userId = :userId",
      ConditionExpression: "recipientId = :userId AND invitationId = :invitation AND ((#status = :pending AND expiresAt > :time) OR #status = :next)",
      ExpressionAttributeNames: { "#status": "status", "#name": "name" },
      ExpressionAttributeValues: {
        ":next": next, ":pending": "pending", ":name": user.name,
        ":userId": user.id, ":invitation": invitationId, ":time": now(),
      },
    }));
    return true;
  } catch (error) {
    if (!isConditionFailure(error)) throw error;
    return false;
  }
}

export async function endAccess(id: string, email: string, status: "cancelled" | "removed") {
  const { client, table } = database();
  try {
    await client.send(new UpdateCommand({
      TableName: table,
      Key: key(id, email),
      UpdateExpression: "SET #status = :next REMOVE inviteHash, invitationId",
      ConditionExpression: "#status = :previous OR #status = :next",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: {
        ":previous": status === "cancelled" ? "pending" : "accepted", ":next": status,
      },
    }));
    return true;
  } catch (error) {
    if (!isConditionFailure(error)) throw error;
    return false;
  }
}

export async function adoptLegacyInvite(id: string, user: User, invitationId: string, hash: string, expiresAt: number, managed: boolean) {
  const { client, table } = database();
  try {
    await client.send(new PutCommand({
      TableName: table,
      Item: {
        ...key(id, user.email), email: user.email, name: user.name,
        recipientId: user.id, invitationId, expiresAt, status: "pending",
      },
      ConditionExpression: (managed ? "" : "attribute_not_exists(PK) OR ") + "(#status = :pending AND inviteHash = :hash AND attribute_not_exists(recipientId))",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: { ":pending": "pending", ":hash": hash },
    }));
  } catch (error) {
    if (!isConditionFailure(error)) throw error;
  }
}

export async function backfillAccess(id: string) {
  const { client, table } = database();
  const marker = { PK: partition(id), SK: "LEGACY_IMPORTED" };
  const markerResult = await client.send(new GetCommand({ TableName: table, Key: marker, ConsistentRead: true }));
  if (markerResult.Item) return;

  const accounts = new Map<string, Pick<User, "email" | "name">>();
  const acceptedIds = new Set<string>();
  const pending = new Map<string, WorkspaceAccess & { inviteHash?: string }>();
  const inviteKeyPrefix = "WORKSPACE_INVITE#";
  const named = id.startsWith(namedWorkspacePrefix);
  const ownerId = named ? id.slice(namedWorkspacePrefix.length) : "";
  let cursor: ScanCommandOutput["LastEvaluatedKey"];
  do {
    const page: ScanCommandOutput = await client.send(new ScanCommand({
      TableName: table,
      ConsistentRead: true,
      ExclusiveStartKey: cursor,
      ProjectionExpression: "PK, SK, id, email, #name, #role, #ttl",
      FilterExpression: "(SK = :profile AND begins_with(PK, :account)) OR (SK = :member AND #role = :memberRole) OR " +
        "(SK = :invite AND attribute_not_exists(managed) AND workspaceId = :workspace" + (named ? " AND namedOwner.id = :owner)" : ")"),
      ExpressionAttributeNames: { "#name": "name", "#role": "role", "#ttl": "ttl" },
      ExpressionAttributeValues: {
        ":profile": "PROFILE", ":account": "USER_EMAIL#", ":member": `WORKSPACE_MEMBER#${id}`, ":memberRole": "member",
        ":invite": "INVITATION", ":workspace": named ? personalWorkspaceId : id, ...(named && { ":owner": ownerId }),
      },
    }));
    for (const item of page.Items ?? []) {
      if (item.SK === "PROFILE") {
        accounts.set(item.id, { email: item.email, name: item.name });
      } else if (item.SK === "INVITATION") {
        if (item.ttl <= (pending.get(item.email)?.expiresAt ?? 0)) continue;
        pending.set(item.email, { email: item.email, status: "pending", expiresAt: item.ttl, inviteHash: item.PK.slice(inviteKeyPrefix.length) });
      } else {
        acceptedIds.add(item.PK.slice("USER#".length));
      }
    }
    cursor = page.LastEvaluatedKey;
  } while (cursor);

  for (const userId of acceptedIds) {
    const account = accounts.get(userId);
    if (account) pending.set(account.email, { ...account, status: "accepted", userId });
  }
  for (const entry of pending.values()) {
    try {
      await client.send(new PutCommand({
        TableName: table, Item: { ...key(id, entry.email), ...entry },
        ConditionExpression: "attribute_not_exists(PK)",
      }));
    } catch (error) {
      if (!isConditionFailure(error)) throw error;
    }
  }
  await client.send(new PutCommand({ TableName: table, Item: marker }));
}

export async function listPeople(id: string) {
  await backfillAccess(id);
  const people: WorkspacePerson[] = [];
  const time = now();
  for await (const item of listPartitionItems(partition(id), prefix)) {
    const { email, name, status, expiresAt } = item as WorkspaceAccess;
    people.push({ email, name, status: status === "pending" && (expiresAt ?? 0) <= time ? "expired" : status, expiresAt });
  }
  const order = { accepted: 0, pending: 1, expired: 2, declined: 3, cancelled: 4, removed: 5 };
  return people.sort((a, b) => order[a.status] - order[b.status] || a.email.localeCompare(b.email));
}
