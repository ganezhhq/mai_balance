import { authFailure, authJson, currentUser } from "@/server/auth/http";

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return authJson({ error: "Sign in to continue." }, 401);
    return authJson({ user });
  } catch (error) {
    return authFailure(error);
  }
}
