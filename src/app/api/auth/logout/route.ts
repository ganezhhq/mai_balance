import { workspaceCookie } from "@/lib/workspaces";
import { NextResponse, type NextRequest } from "next/server";
import { authFailure, authJson, cookieOptions, isSameOrigin, sessionCookie } from "@/server/auth/http";
import { authService } from "@/server/auth/service";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);

  try {
    await authService.logout(request.cookies.get(sessionCookie)?.value);
    const response = new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
    response.cookies.set(sessionCookie, "", cookieOptions(0));
    response.cookies.set(workspaceCookie, "", cookieOptions(0));
    return response;
  } catch (error) {
    return authFailure(error);
  }
}
