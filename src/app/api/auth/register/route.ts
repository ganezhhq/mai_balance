import type { NextRequest } from "next/server";
import { authFailure, authJson, isSameOrigin, sessionCookie, setSignedInCookies } from "@/server/auth/http";
import { createUserInput } from "@/server/auth/schemas";
import { authService } from "@/server/auth/service";
import { statementMailboxOwner } from "@/server/payments/mailbox-config";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  const input = createUserInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return authJson({ error: "Enter your name, a valid email, and a password of at least 15 characters." }, 400);

  try {
    if (input.data.email === statementMailboxOwner()) {
      return authJson({ error: "This email is unavailable for registration. Sign in if you already have an account." }, 409);
    }
    const result = await authService.register(input.data);
    if (result.status === "exists") return authJson({ error: "An account already uses this email. Sign in to continue." }, 409);
    if (result.status === "limited") return authJson({ error: "Too many signup attempts. Try again shortly." }, 429, {
      "Retry-After": String(result.retryAfter),
    });

    await authService.logout(request.cookies.get(sessionCookie)?.value);
    const response = authJson({ user: result.user }, 201);
    setSignedInCookies(response, result.token);
    return response;
  } catch (error) {
    return authFailure(error);
  }
}
