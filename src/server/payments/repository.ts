import { createHash } from "node:crypto";
import { DeleteCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { BudgetCategory } from "@/lib/finance";
import type { BankPayment, StatementPayment } from "@/lib/payments";
import { database, isConditionFailure } from "../db";
import { listUserItems, userPartition } from "../user-items";

const prefix = "BANK_PAYMENT#";

function paymentKey(userId: string, id: string) {
  return { PK: userPartition(userId), SK: prefix + id };
}

export const paymentsRepository = {
  async list(userId: string) {
    const payments: BankPayment[] = [];
    for await (const item of listUserItems(userId, prefix)) {
      const { id, accountId, date, description, amountMinor, category } = item as BankPayment;
      payments.push({ id, accountId, date, description, amountMinor, ...(category && { category }) });
    }
    return payments.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  },

  async import(userId: string, accountId: string, rows: StatementPayment[]) {
    const { client, table } = database();
    let added = 0;
    for (let offset = 0; offset < rows.length; offset += 10) {
      const batch = rows.slice(offset, offset + 10);
      const results = await Promise.allSettled(batch.map(async ({ date, amountMinor, description, occurrence }) => {
        const identity = [accountId, date, amountMinor, description.toLowerCase().replace(/\s+/g, " "), occurrence];
        const id = createHash("sha256").update(JSON.stringify(identity)).digest("hex");
        try {
          await client.send(new PutCommand({
            TableName: table,
            Item: { ...paymentKey(userId, id), id, accountId, date, amountMinor, description },
            ConditionExpression: "attribute_not_exists(PK)",
          }));
          return true;
        } catch (error) {
          if (!isConditionFailure(error)) throw error;
          return false;
        }
      }));
      for (const result of results) {
        if (result.status === "rejected") throw new Error("Payment import was incomplete", { cause: result.reason });
        if (result.value) added += 1;
      }
    }
    return { added, duplicates: rows.length - added };
  },

  async delete(userId: string, id: string) {
    const { client, table } = database();
    await client.send(new DeleteCommand({ TableName: table, Key: paymentKey(userId, id) }));
  },

  async categorize(scope: string, id: string, category: BudgetCategory | null) {
    const { client, table } = database();
    await client.send(new UpdateCommand({
      TableName: table,
      Key: paymentKey(scope, id),
      ConditionExpression: "attribute_exists(PK)",
      UpdateExpression: category ? "SET #category = :category" : "REMOVE #category",
      ExpressionAttributeNames: { "#category": "category" },
      ...(category && { ExpressionAttributeValues: { ":category": category } }),
    }));
  },
};
