import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { authService, sessionSeconds } from "./service";
import { workspaceCookie } from "@/lib/workspaces";

export const sessionCookie = "mai_balance_session";

export function appUrl() {
  return new URL(process.env.APP_ORIGIN ?? `http://localhost:${process.env.PORT ?? 3000}`);
}

export function cookieOptions(maxAge = sessionSeconds) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: appUrl().protocol === "https:",
    path: "/",
    maxAge,
  };
}

export function authJson(data: object, status = 200, headers?: Record<string, string>) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

export function isSameOrigin(request: Request) {
  return request.headers.get("origin") === appUrl().origin;
}

export function setSignedInCookies(response: NextResponse, token: string) {
  response.cookies.set(sessionCookie, token, cookieOptions());
  response.cookies.set(workspaceCookie, "", cookieOptions(0));
}

export function authFailure(error: unknown) {
  console.error("Authentication request failed", error);
  return authJson({ error: "Authentication is temporarily unavailable." }, 500);
}

export const currentUser = cache(async () => {
  const cookieStore = await cookies();
  return authService.getUser(cookieStore.get(sessionCookie)?.value);
});

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
