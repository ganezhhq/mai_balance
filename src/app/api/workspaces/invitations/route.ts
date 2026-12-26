import { z } from "zod";
import { workspaceCookie, workspaceId } from "@/lib/workspaces";
import { authJson, cookieOptions, currentUser, isSameOrigin } from "@/server/auth/http";
import { respondToInvitation } from "@/server/workspaces/invitations";

const invitationResponse = z.object({
  action: z.enum(["accept", "decline"]),
  workspaceId,
  invitationId: z.uuid(),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return authJson({ error: "Invalid request origin." }, 403);
  try {
    const user = await currentUser();
    if (!user) return authJson({ error: "Sign in to continue." }, 401);
    const input = invitationResponse.safeParse(await request.json().catch(() => null));
    if (!input.success) return authJson({ error: "Choose an invitation to respond to." }, 400);
    const { workspaceId, invitationId, action } = input.data;
    if (!await respondToInvitation(user, workspaceId, invitationId, action)) {
      return authJson({ error: "This invitation is no longer available." }, 404);
    }
    const response = authJson({ updated: true });
    if (action === "accept") response.cookies.set(workspaceCookie, workspaceId, cookieOptions());
    return response;
  } catch (error) {
    console.error("Workspace invitation response failed", error instanceof Error ? error.name : "Unknown error");
    return authJson({ error: "Couldn’t update this invitation. Try again." }, 500);
  }
}
