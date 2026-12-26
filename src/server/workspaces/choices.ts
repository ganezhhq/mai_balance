import { cache } from "react";
import { personalWorkspaceId } from "@/lib/workspaces";
import type { User } from "../auth/repository";
import { workspaces } from "./repository";

export const workspaceChoices = cache(async (user: User) => {
  const [options, preferredId] = await Promise.all([workspaces.list(user), workspaces.defaultId(user.id)]);
  const defaultId = options.some(({ id }) => id === preferredId) ? preferredId : personalWorkspaceId;
  return { options, defaultId };
});
