import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import type { Server } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { CreateTableCommand, DescribeTableCommand } from "@aws-sdk/client-dynamodb";
import { databaseClient, localEndpoint, localTable } from "../src/server/db";

const requirePackage = createRequire(join(process.cwd(), "package.json"));
const dynalite = requirePackage("dynalite") as (options: { path: string; createTableMs: number }) => Server;

async function run() {
  const port = process.env.PORT ?? "3000";
  process.env.APP_ORIGIN ??= `http://localhost:${port}`;
  process.env.DYNAMODB_ENDPOINT ??= localEndpoint;
  process.env.DYNAMODB_TABLE ??= localTable;

  let emulator: Server | undefined;
  try {
    if (process.env.DYNAMODB_ENDPOINT === localEndpoint) {
      const dataPath = resolve(process.env.MAI_LOCAL_DB_PATH ?? ".local/dynamodb");
      await mkdir(dataPath, { recursive: true });
      emulator = dynalite({ path: dataPath, createTableMs: 0 });
      const endpoint = new URL(localEndpoint);
      emulator.listen(Number(endpoint.port), endpoint.hostname);
      await once(emulator, "listening");

      const client = databaseClient();
      const table = process.env.DYNAMODB_TABLE;
      try {
        await client.send(new DescribeTableCommand({ TableName: table }));
      } catch (error) {
        if (!(error instanceof Error) || error.name !== "ResourceNotFoundException") throw error;
        await client.send(new CreateTableCommand({
          TableName: table,
          BillingMode: "PAY_PER_REQUEST",
          AttributeDefinitions: [
            { AttributeName: "PK", AttributeType: "S" },
            { AttributeName: "SK", AttributeType: "S" },
          ],
          KeySchema: [
            { AttributeName: "PK", KeyType: "HASH" },
            { AttributeName: "SK", KeyType: "RANGE" },
          ],
        }));
      }
    }

    const cli = requirePackage.resolve("next/dist/bin/next");
    const app = spawn(process.execPath, [cli, "dev", "--hostname", "localhost", "--port", port], {
      stdio: "inherit",
    });
    const stop = () => app.kill();
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    try {
      const [code] = await once(app, "exit");
      process.exitCode = code ?? 0;
    } finally {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
    }
  } finally {
    emulator?.close();
  }
}

run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
