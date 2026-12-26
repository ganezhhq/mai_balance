import { DeleteCommand, GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { database, isConditionFailure } from "../db";

export type User = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "member";
  selfRegistered?: true;
};

type Account = User & { passwordHash: string; disabled?: boolean };
type Session = { email: string; userId: string; ttl: number };

function userKey(email: string) {
  return { PK: `USER_EMAIL#${email}`, SK: "PROFILE" };
}

function sessionKey(digest: string) {
  return { PK: `SESSION#${digest}`, SK: "SESSION" };
}

export const authRepository = {
  async getAccount(email: string) {
    const { client, table } = database();
    const result = await client.send(new GetCommand({
      TableName: table,
      Key: userKey(email),
      ConsistentRead: true,
    }));
    return result.Item as Account | undefined;
  },

  async createAccount(account: Account) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table,
      Item: { ...userKey(account.email), ...account },
      ConditionExpression: "attribute_not_exists(PK)",
    }));
  },

  async recordAttempt(partition: string, now: number, limit: number) {
    const { client, table } = database();
    const windowSeconds = 15 * 60;
    const resetAt = now - (now % windowSeconds) + windowSeconds;
    try {
      await client.send(new UpdateCommand({
        TableName: table,
        Key: { PK: partition, SK: `WINDOW#${resetAt}` },
        UpdateExpression: "SET #ttl = :ttl ADD #count :one",
        ConditionExpression: "attribute_not_exists(#count) OR #count < :limit",
        ExpressionAttributeNames: { "#count": "count", "#ttl": "ttl" },
        ExpressionAttributeValues: { ":ttl": resetAt, ":one": 1, ":limit": limit },
      }));
      return 0;
    } catch (error) {
      if (!isConditionFailure(error)) throw error;
      return resetAt - now;
    }
  },

  async createSession(digest: string, session: Session) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table,
      Item: { ...sessionKey(digest), ...session },
    }));
  },

  async getSession(digest: string) {
    const { client, table } = database();
    const result = await client.send(new GetCommand({
      TableName: table,
      Key: sessionKey(digest),
      ConsistentRead: true,
    }));
    return result.Item as Session | undefined;
  },

  async deleteSession(digest: string) {
    const { client, table } = database();
    await client.send(new DeleteCommand({ TableName: table, Key: sessionKey(digest) }));
  },
};
