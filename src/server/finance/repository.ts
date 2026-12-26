import { DeleteCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { Budget, BudgetCategory, NetWorthSnapshot, SavingsGoal } from "@/lib/finance";
import { database } from "../db";
import { listUserItems, userPartition } from "../user-items";

const goalPrefix = "SAVINGS_GOAL#";
const budgetPrefix = "BUDGET#";
const snapshotPrefix = "NET_WORTH#";
const key = (scope: string, SK: string) => ({ PK: userPartition(scope), SK });

export const financeRepository = {
  async goals(scope: string) {
    const goals: SavingsGoal[] = [];
    for await (const item of listUserItems(scope, goalPrefix)) {
      const { id, name, targetMinor, savedMinor, targetDate, version } = item as SavingsGoal;
      goals.push({ id, name, targetMinor, savedMinor, targetDate, version });
    }
    return goals.sort((a, b) => (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999") || a.name.localeCompare(b.name));
  },
  async saveGoal(scope: string, goal: SavingsGoal, version?: number) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table, Item: { ...key(scope, goalPrefix + goal.id), ...goal },
      ...(version === undefined ? { ConditionExpression: "attribute_not_exists(PK)" } : {
        ConditionExpression: "#version = :previous",
        ExpressionAttributeNames: { "#version": "version" },
        ExpressionAttributeValues: { ":previous": version },
      }),
    }));
  },
  async removeGoal(scope: string, id: string, version: number) {
    const { client, table } = database();
    await client.send(new DeleteCommand({
      TableName: table, Key: key(scope, goalPrefix + id),
      ConditionExpression: "attribute_not_exists(PK) OR #version = :previous",
      ExpressionAttributeNames: { "#version": "version" },
      ExpressionAttributeValues: { ":previous": version },
    }));
  },
  async budgets(scope: string, month: string) {
    const budgets: Budget[] = [];
    for await (const item of listUserItems(scope, budgetPrefix + month + "#")) {
      const { category, limitMinor } = item as Budget;
      budgets.push({ month, category, limitMinor });
    }
    return budgets;
  },
  async saveBudget(scope: string, budget: Budget) {
    const { client, table } = database();
    await client.send(new PutCommand({ TableName: table, Item: { ...key(scope, budgetPrefix + budget.month + "#" + budget.category), ...budget } }));
  },
  async removeBudget(scope: string, month: string, category: BudgetCategory) {
    const { client, table } = database();
    await client.send(new DeleteCommand({ TableName: table, Key: key(scope, budgetPrefix + month + "#" + category) }));
  },
  async snapshots(scope: string) {
    const snapshots: NetWorthSnapshot[] = [];
    for await (const item of listUserItems(scope, snapshotPrefix)) {
      const { date, bankMinor, investmentMinor, liabilitiesMinor } = item as NetWorthSnapshot;
      snapshots.push({ date, bankMinor, investmentMinor, liabilitiesMinor });
    }
    return snapshots.sort((a, b) => a.date.localeCompare(b.date));
  },
  async saveSnapshot(scope: string, snapshot: NetWorthSnapshot) {
    const { client, table } = database();
    await client.send(new PutCommand({ TableName: table, Item: { ...key(scope, snapshotPrefix + snapshot.date), ...snapshot } }));
  },
};
