import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "./passwords";
import { authRepository, type User } from "./repository";
import { isConditionFailure } from "../db";
import type { createUserInput, loginInput } from "./schemas";
import type { z } from "zod";

export const sessionSeconds = 7 * 24 * 60 * 60;

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function publicUser({ id, email, name, role, selfRegistered }: User): User {
  return { id, email, name, role, ...(selfRegistered && { selfRegistered }) };
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

async function createAccount({ email, name, password }: z.infer<typeof createUserInput>, role: User["role"], selfRegistered?: true) {
  const user: User = { id: randomUUID(), email, name, role, ...(selfRegistered && { selfRegistered }) };
  await authRepository.createAccount({ ...user, passwordHash: await hashPassword(password) });
  return user;
}

async function startSession(user: User) {
  const token = randomBytes(32).toString("base64url");
  await authRepository.createSession(digest(token), {
    email: user.email,
    userId: user.id,
    ttl: nowSeconds() + sessionSeconds,
  });
  return { status: "ok", token, user: publicUser(user) } as const;
}

export const authService = {
  createUser: createAccount,

  async register(input: z.infer<typeof createUserInput>) {
    const retryAfter = await authRepository.recordAttempt("SIGNUP", nowSeconds(), 30);
    if (retryAfter) return { status: "limited", retryAfter } as const;
    let user: User;
    try {
      user = await createAccount(input, "member", true);
    } catch (error) {
      if (!isConditionFailure(error)) throw error;
      return { status: "exists" } as const;
    }
    return startSession(user);
  },

  async login({ email, password }: z.infer<typeof loginInput>) {
    const retryAfter = await authRepository.recordAttempt(`LOGIN#${digest(email)}`, nowSeconds(), 10);
    if (retryAfter) return { status: "limited", retryAfter } as const;

    const account = await authRepository.getAccount(email);
    const verified = await verifyPassword(password, account?.passwordHash);
    if (!verified || !account || account.disabled) return { status: "invalid" } as const;

    return startSession(account);
  },

  async getUser(token: string | undefined) {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const session = await authRepository.getSession(digest(token));
    if (!session || session.ttl <= nowSeconds()) return null;

    const account = await authRepository.getAccount(session.email);
    if (!account || account.disabled || account.id !== session.userId) return null;
    return publicUser(account);
  },

  async logout(token: string | undefined) {
    if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
      await authRepository.deleteSession(digest(token));
    }
  },
};
