import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// IamCandidate's versioned scrypt format with a higher work factor for new accounts.
const workFactor = { N: 32_768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, 64, workFactor, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${workFactor.N}$${workFactor.r}$${workFactor.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored?: string) {
  const [scheme, cost, blockSize, parallelism, salt, hash] = stored?.split("$") ?? [];
  const validFormat = scheme === "scrypt" &&
    Number(cost) === workFactor.N &&
    Number(blockSize) === workFactor.r &&
    Number(parallelism) === workFactor.p &&
    Boolean(salt && hash);
  const key = await derive(password, validFormat ? Buffer.from(salt, "base64") : Buffer.alloc(16));
  const expected = validFormat ? Buffer.from(hash, "base64") : Buffer.alloc(0);

  return validFormat && key.length === expected.length && timingSafeEqual(key, expected);
}
