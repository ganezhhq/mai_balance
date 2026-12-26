import { createInterface } from "node:readline";
import { isConditionFailure, localEndpoint, localTable } from "../src/server/db";
import { createUserInput } from "../src/server/auth/schemas";
import { authService } from "../src/server/auth/service";

async function run() {
  const [email, name, role = "admin"] = process.argv.slice(2);
  if (!email || !name || !["admin", "member"].includes(role) || process.stdin.isTTY) {
    throw new Error('Pipe a password to npm run create-user -- <email> "<name>" [admin|member].');
  }

  const input = createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false });
  let password: string | undefined;
  for await (const line of input) {
    password = line;
    input.close();
    break;
  }

  const parsed = createUserInput.safeParse({ email, name, password });
  if (!parsed.success) throw new Error("Use a valid email, a name up to 80 characters, and a password of 15–256 characters.");

  if (!process.env.DYNAMODB_TABLE || process.env.DYNAMODB_TABLE === localTable) {
    process.env.DYNAMODB_ENDPOINT ??= localEndpoint;
    process.env.DYNAMODB_TABLE ??= localTable;
  }

  await authService.createUser(parsed.data, role === "member" ? "member" : "admin");
  console.log(`Created ${role} account for ${parsed.data.email}.`);
}

run().catch((error: unknown) => {
  console.error(isConditionFailure(error) ? "An account already exists for that email." : error);
  process.exitCode = 1;
});
