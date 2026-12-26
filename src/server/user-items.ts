import { QueryCommand, type QueryCommandOutput } from "@aws-sdk/lib-dynamodb";
import { database } from "./db";

export function userPartition(userId: string) {
  return `USER#${userId}`;
}

export function partitionItemsQuery(partition: string, prefix: string) {
  return {
    KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
    ExpressionAttributeValues: { ":pk": partition, ":prefix": prefix },
    ConsistentRead: true,
  };
}

export function userItemsQuery(userId: string, prefix: string) {
  return partitionItemsQuery(userPartition(userId), prefix);
}

export async function* listPartitionItems(partition: string, prefix: string) {
  const { client, table } = database();
  let cursor: QueryCommandOutput["LastEvaluatedKey"];
  do {
    const page: QueryCommandOutput = await client.send(new QueryCommand({
      TableName: table,
      ...partitionItemsQuery(partition, prefix),
      ExclusiveStartKey: cursor,
    }));
    yield* page.Items ?? [];
    cursor = page.LastEvaluatedKey;
  } while (cursor);
}

export function listUserItems(userId: string, prefix: string) {
  return listPartitionItems(userPartition(userId), prefix);
}
