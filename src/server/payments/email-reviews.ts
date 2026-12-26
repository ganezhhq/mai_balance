import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { database } from "../db";
import { listUserItems, userPartition } from "../user-items";

const prefix = "PAYMENT_EMAIL_REVIEW#";

export async function reviewedEmailIds(userId: string) {
  const ids = new Set<string>();
  for await (const item of listUserItems(userId, prefix)) ids.add(String(item.SK).slice(prefix.length));
  return ids;
}

export async function markEmailReviewed(userId: string, emailId: string) {
  const { client, table } = database();
  await client.send(new PutCommand({
    TableName: table,
    Item: { PK: userPartition(userId), SK: prefix + emailId, reviewedAt: new Date().toISOString() },
  }));
}
