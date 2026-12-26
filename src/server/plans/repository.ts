import { DeleteCommand, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { SpendingPlan } from "@/lib/plans";
import { database } from "../db";
import { listUserItems, userPartition } from "../user-items";

const planPrefix = "SPENDING_PLAN#";

function planKey(userId: string, planId: string) {
  return { PK: userPartition(userId), SK: planPrefix + planId };
}

function toPlan({ id, title, estimateMinor, targetDate, status, createdAt, version }: SpendingPlan): SpendingPlan {
  return { id, title, estimateMinor, targetDate, status, createdAt, version };
}

export const spendingPlanRepository = {
  async list(userId: string) {
    const plans: SpendingPlan[] = [];
    for await (const item of listUserItems(userId, planPrefix)) {
      plans.push(toPlan(item as SpendingPlan));
    }
    return plans;
  },

  async get(userId: string, id: string) {
    const { client, table } = database();
    const result = await client.send(new GetCommand({
      TableName: table,
      Key: planKey(userId, id),
      ConsistentRead: true,
    }));
    return result.Item ? toPlan(result.Item as SpendingPlan) : null;
  },

  async create(userId: string, plan: SpendingPlan) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table,
      Item: { ...planKey(userId, plan.id), ...plan },
      ConditionExpression: "attribute_not_exists(PK)",
    }));
  },

  async update(userId: string, plan: SpendingPlan, previousVersion: number) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table,
      Item: { ...planKey(userId, plan.id), ...plan },
      ConditionExpression: "#version = :previous",
      ExpressionAttributeNames: { "#version": "version" },
      ExpressionAttributeValues: { ":previous": previousVersion },
    }));
  },

  async delete(userId: string, id: string, previousVersion: number) {
    const { client, table } = database();
    await client.send(new DeleteCommand({
      TableName: table,
      Key: planKey(userId, id),
      ConditionExpression: "attribute_not_exists(PK) OR #version = :previous",
      ExpressionAttributeNames: { "#version": "version" },
      ExpressionAttributeValues: { ":previous": previousVersion },
    }));
  },
};
