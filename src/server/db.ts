import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export const localEndpoint = "http://127.0.0.1:8170";
export const localTable = "mai-balance-local";

let client: DynamoDBClient | undefined;
let documents: DynamoDBDocumentClient | undefined;

export function isConditionFailure(error: unknown) {
  return error instanceof Error && error.name === "ConditionalCheckFailedException";
}

export function databaseClient() {
  const endpoint = process.env.DYNAMODB_ENDPOINT;

  client ??= new DynamoDBClient({
    region: process.env.AWS_REGION ?? "ap-south-1",
    ...(endpoint && {
      endpoint,
      credentials: { accessKeyId: "local", secretAccessKey: "local" },
    }),
  });
  return client;
}

export function database() {
  const table = process.env.DYNAMODB_TABLE;
  if (!table) throw new Error("DYNAMODB_TABLE is required");

  documents ??= DynamoDBDocumentClient.from(databaseClient());
  return { client: documents, table };
}
