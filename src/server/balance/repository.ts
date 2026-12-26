import { DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { legacyBankAccountId, type BalanceEntry, type BankAccount } from "@/lib/balance";
import { database, isConditionFailure } from "../db";
import { listUserItems, userItemsQuery, userPartition } from "../user-items";

const legacyAccount: BankAccount = { id: legacyBankAccountId, name: "Bank account", archived: false };

function accountKey(userId: string, accountId: string) {
  return { PK: userPartition(userId), SK: `BANK_ACCOUNT#${accountId}` };
}

function entryPrefix(accountId: string) {
  // Existing entries keep their original keys and belong to the legacy account.
  return accountId === legacyBankAccountId ? "BALANCE#" : `ACCOUNT_BALANCE#${accountId}#`;
}

function entryKey(userId: string, accountId: string, date: string) {
  return { PK: userPartition(userId), SK: entryPrefix(accountId) + date };
}

export const balanceRepository = {
  async list(userId: string, accountId: string): Promise<BalanceEntry[]> {
    const entries: BalanceEntry[] = [];
    for await (const item of listUserItems(userId, entryPrefix(accountId))) {
      entries.push({ date: item.date, amountMinor: item.amountMinor });
    }
    return entries;
  },

  async latest(userId: string, accountId: string, asOf?: string): Promise<BalanceEntry | null> {
    const { client, table } = database();
    const prefix = entryPrefix(accountId);
    const page = await client.send(new QueryCommand({
      TableName: table,
      ...(asOf ? {
        KeyConditionExpression: "PK = :pk AND SK BETWEEN :start AND :end",
        ExpressionAttributeValues: { ":pk": userPartition(userId), ":start": prefix, ":end": prefix + asOf },
        ConsistentRead: true,
      } : userItemsQuery(userId, prefix)),
      ScanIndexForward: false,
      Limit: 1,
    }));
    const item = page.Items?.[0];
    return item ? { date: item.date, amountMinor: item.amountMinor } : null;
  },

  async create(userId: string, accountId: string, entry: BalanceEntry) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table,
      Item: { ...entryKey(userId, accountId, entry.date), ...entry },
      ConditionExpression: "attribute_not_exists(PK)",
    }));
  },

  async update(userId: string, accountId: string, entry: BalanceEntry, previousAmountMinor: number) {
    const { client, table } = database();
    await client.send(new UpdateCommand({
      TableName: table,
      Key: entryKey(userId, accountId, entry.date),
      UpdateExpression: "SET amountMinor = :amount",
      ConditionExpression: "amountMinor = :previous OR amountMinor = :amount",
      ExpressionAttributeValues: { ":previous": previousAmountMinor, ":amount": entry.amountMinor },
    }));
  },

  async delete(userId: string, accountId: string, date: string, previousAmountMinor: number) {
    // Preserve the migrated account even if its last original entry is deleted.
    await ensureLegacyAccount(userId, accountId);
    const { client, table } = database();
    await client.send(new DeleteCommand({
      TableName: table,
      Key: entryKey(userId, accountId, date),
      ConditionExpression: "attribute_not_exists(PK) OR amountMinor = :previous",
      ExpressionAttributeValues: { ":previous": previousAmountMinor },
    }));
  },
};

function toAccount(item: BankAccount): BankAccount {
  return { id: item.id, name: item.name, archived: item.archived };
}

async function ensureLegacyAccount(userId: string, accountId: string) {
  if (accountId !== legacyBankAccountId) return;

  try {
    await bankAccountRepository.create(userId, legacyAccount);
  } catch (error) {
    if (!isConditionFailure(error)) throw error;
  }
}

export const bankAccountRepository = {
  async list(userId: string): Promise<BankAccount[]> {
    const accounts: BankAccount[] = [];
    for await (const item of listUserItems(userId, "BANK_ACCOUNT#")) {
      accounts.push(toAccount(item as BankAccount));
    }
    if (!accounts.some(({ id }) => id === legacyBankAccountId) && await balanceRepository.latest(userId, legacyBankAccountId)) {
      accounts.push(legacyAccount);
    }
    return accounts.sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  },

  async get(userId: string, accountId: string): Promise<BankAccount | null> {
    const { client, table } = database();
    const result = await client.send(new GetCommand({
      TableName: table,
      Key: accountKey(userId, accountId),
      ConsistentRead: true,
    }));
    if (result.Item) return toAccount(result.Item as BankAccount);
    return accountId === legacyBankAccountId && await balanceRepository.latest(userId, accountId)
      ? legacyAccount
      : null;
  },

  async create(userId: string, account: BankAccount) {
    const { client, table } = database();
    await client.send(new PutCommand({
      TableName: table,
      Item: { ...accountKey(userId, account.id), ...account },
      ConditionExpression: "attribute_not_exists(PK)",
    }));
  },

  async update(userId: string, account: BankAccount, patch: { name: string } | { archived: boolean }) {
    await ensureLegacyAccount(userId, account.id);
    const { client, table } = database();
    const [field, value] = "name" in patch ? ["name", patch.name] : ["archived", patch.archived];
    const result = await client.send(new UpdateCommand({
      TableName: table,
      Key: accountKey(userId, account.id),
      UpdateExpression: "SET #field = :value",
      ConditionExpression: "attribute_exists(PK)",
      ExpressionAttributeNames: { "#field": field },
      ExpressionAttributeValues: { ":value": value },
      ReturnValues: "ALL_NEW",
    }));
    return toAccount(result.Attributes as BankAccount);
  },
};
