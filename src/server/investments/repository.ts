import { DeleteCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { Investment } from "@/lib/investments";
import { database } from "../db";
import { listUserItems, userPartition } from "../user-items";

const prefix = "INVESTMENT#";
const key = (scope: string, id: string) => ({ PK: userPartition(scope), SK: prefix + id });

export const investments = {
  async list(scope: string) {
    const result: Investment[] = [];
    for await (const item of listUserItems(scope, prefix)) {
      const { id, name, category, investedMinor, manualValueMinor, grams, purity, goldKarat, version } = item as Investment;
      result.push({ id, name, category, investedMinor, manualValueMinor, grams, purity, goldKarat, version });
    }
    return result.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  },

  async save(scope: string, investment: Investment, previousVersion?: number) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table,
      Item: { ...key(scope, investment.id), ...investment },
      ...(previousVersion === undefined
        ? { ConditionExpression: "attribute_not_exists(PK)" }
        : {
          ConditionExpression: "#version = :previous",
          ExpressionAttributeNames: { "#version": "version" },
          ExpressionAttributeValues: { ":previous": previousVersion },
        }),
    }));
  },

  async remove(scope: string, id: string, version: number) {
    const { client, table } = database();
    await client.send(new DeleteCommand({
      TableName: table,
      Key: key(scope, id),
      ConditionExpression: "attribute_not_exists(PK) OR #version = :previous",
      ExpressionAttributeNames: { "#version": "version" },
      ExpressionAttributeValues: { ":previous": version },
    }));
  },
};
