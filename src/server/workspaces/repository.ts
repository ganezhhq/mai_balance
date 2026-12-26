import { GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { cache } from "react";
import { namedWorkspacePrefix, personalWorkspaceId, type Workspace } from "@/lib/workspaces";
import type { User } from "../auth/repository";
import { database, isConditionFailure } from "../db";
import { listUserItems, userPartition } from "../user-items";
import { getAccess } from "./access";

const memberPrefix = "WORKSPACE_MEMBER#";
const profileKey = (id: string) => ({ PK: `WORKSPACE#${id}`, SK: "PROFILE" });
const membershipKey = (userId: string, id: string) => ({ PK: userPartition(userId), SK: memberPrefix + id });
const preferenceKey = (userId: string) => ({ PK: userPartition(userId), SK: "WORKSPACE_PREFERENCES" });

type Profile = { id: string; name: string; ownerId: string };
type WorkspaceIdentity = Pick<User, "id" | "name">;

async function get(key: { PK: string; SK: string }) {
  const { client, table } = database();
  return (await client.send(new GetCommand({ TableName: table, Key: key, ConsistentRead: true }))).Item;
}

const preferences = cache((userId: string) => get(preferenceKey(userId)));

async function personal(user: WorkspaceIdentity): Promise<Workspace> {
  const settings = await preferences(user.id);
  return { id: personalWorkspaceId, name: settings?.workspaceName ?? user.name, role: "owner" };
}

async function memberWorkspace(user: User, id: string, name: string, role: Workspace["role"]): Promise<Workspace | undefined> {
  if (role !== "owner") {
    const entry = await getAccess(id, user.email);
    if (entry && (entry.status !== "accepted" || entry.userId !== user.id)) return undefined;
  }
  if (id.startsWith(namedWorkspacePrefix)) {
    const owner = await preferences(id.slice(namedWorkspacePrefix.length));
    return { id, name: owner?.workspaceName ?? name, role };
  }
  return { id, name, role };
}

async function updatePreference(userId: string, field: "defaultId" | "workspaceName", value: string) {
  const { client, table } = database();
  await client.send(new UpdateCommand({
    TableName: table,
    Key: preferenceKey(userId),
    UpdateExpression: "SET #field = :value",
    ExpressionAttributeNames: { "#field": field },
    ExpressionAttributeValues: { ":value": value },
  }));
}

async function addMembership(userId: string, profile: Profile) {
  const { client, table } = database();
  await client.send(new PutCommand({
    TableName: table,
    Item: {
      ...membershipKey(userId, profile.id),
      id: profile.id, name: profile.name, role: profile.ownerId === userId ? "owner" : "member",
    },
  }));
}

export const workspaces = {
  personal,

  async get(user: User, id: string): Promise<Workspace | undefined> {
    if (id === personalWorkspaceId) return personal(user);
    const item = await get(membershipKey(user.id, id));
    return item && memberWorkspace(user, id, item.name, item.role);
  },

  async list(user: User) {
    const memberships: Workspace[] = [];
    for await (const { id, name, role } of listUserItems(user.id, memberPrefix)) memberships.push({ id, name, role });
    const result = await Promise.all(memberships.map(({ id, name, role }) => memberWorkspace(user, id, name, role)));
    const accessible = result.filter((workspace) => workspace !== undefined);
    return [await personal(user), ...accessible.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))];
  },

  async create(userId: string, id: string, name: string) {
    const { client, table } = database();
    const profile = { id, name, ownerId: userId };
    try {
      await client.send(new PutCommand({
        TableName: table,
        Item: { ...profileKey(id), ...profile },
        ConditionExpression: "attribute_not_exists(PK)",
      }));
    } catch (error) {
      if (!isConditionFailure(error)) throw error;
      const existing = await get(profileKey(id));
      if (existing?.ownerId !== userId || existing.name !== name) return false;
    }
    await addMembership(userId, profile);
    return true;
  },

  async defaultId(userId: string): Promise<string> {
    return (await preferences(userId))?.defaultId ?? personalWorkspaceId;
  },

  async setDefault(userId: string, id: string) {
    await updatePreference(userId, "defaultId", id);
  },

  async renamePersonal(userId: string, name: string) {
    await updatePreference(userId, "workspaceName", name);
  },

  async invitationProfile(id: string, initialName: string): Promise<Profile | undefined> {
    if (id.startsWith(namedWorkspacePrefix)) {
      const ownerId = id.slice(namedWorkspacePrefix.length);
      const workspace = await personal({ id: ownerId, name: initialName });
      return { id, ownerId, name: workspace.name };
    }
    return await get(profileKey(id)) as Profile | undefined;
  },

  addMembership,
};
