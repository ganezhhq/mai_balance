import { DeleteCommand, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { RecurringRecord } from "@/lib/recurring";
import { database } from "../db";
import { listUserItems, userPartition } from "../user-items";

const prefix = "RECURRING_RECORD#";

function recordKey(userId: string, id: string) {
  return { PK: userPartition(userId), SK: prefix + id };
}

function recordData({ id, name, kind, amountMinor, dayOfMonth, version }: RecurringRecord): RecurringRecord {
  return { id, name, kind, amountMinor, dayOfMonth, version };
}

export const recurringRepository = {
  async list(userId: string) {
    const records: RecurringRecord[] = [];
    for await (const item of listUserItems(userId, prefix)) {
      records.push(recordData(item as RecurringRecord));
    }
    return records.sort((a, b) =>
      (a.dayOfMonth ?? 32) - (b.dayOfMonth ?? 32) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
  },

  async get(userId: string, id: string) {
    const { client, table } = database();
    const result = await client.send(new GetCommand({
      TableName: table,
      Key: recordKey(userId, id),
      ConsistentRead: true,
    }));
    return result.Item ? recordData(result.Item as RecurringRecord) : null;
  },

  async create(userId: string, record: RecurringRecord) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table,
      Item: { ...recordKey(userId, record.id), ...record },
      ConditionExpression: "attribute_not_exists(PK)",
    }));
  },

  async update(userId: string, record: RecurringRecord, previousVersion: number) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table,
      Item: { ...recordKey(userId, record.id), ...record },
      ConditionExpression: "#version = :previous",
      ExpressionAttributeNames: { "#version": "version" },
      ExpressionAttributeValues: { ":previous": previousVersion },
    }));
  },

  async delete(userId: string, id: string, version: number) {
    const { client, table } = database();
    await client.send(new DeleteCommand({
      TableName: table,
      Key: recordKey(userId, id),
      ConditionExpression: "attribute_not_exists(PK) OR #version = :version",
      ExpressionAttributeNames: { "#version": "version" },
      ExpressionAttributeValues: { ":version": version },
    }));
  },
};
