import { type NextRequest } from "next/server";
import { authFailure, authJson, isSameOrigin, sessionCookie, setSignedInCookies } from "@/server/auth/http";
import { loginInput } from "@/server/auth/schemas";
import { authService } from "@/server/auth/service";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);

  const input = loginInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return authJson({ error: "Enter a valid email and password." }, 400);

  try {
    const result = await authService.login(input.data);
    if (result.status === "limited") {
      return authJson({ error: "Too many sign-in attempts. Try again shortly." }, 429, {
        "Retry-After": String(result.retryAfter),
      });
    }
    if (result.status === "invalid") return authJson({ error: "Email or password is incorrect." }, 401);

    const response = authJson({ user: result.user });
    const previousToken = request.cookies.get(sessionCookie)?.value;
    await authService.logout(previousToken);
    setSignedInCookies(response, result.token);
    return response;
  } catch (error) {
    return authFailure(error);
  }
}
