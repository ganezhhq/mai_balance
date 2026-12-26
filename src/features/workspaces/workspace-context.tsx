"use client";

import { createContext, useCallback, useContext } from "react";
import { personalWorkspaceId, workspaceHeader } from "@/lib/workspaces";

export const WorkspaceContext = createContext(personalWorkspaceId);

export function useWorkspaceFetch() {
  const workspace = useContext(WorkspaceContext);
  return useCallback((url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set(workspaceHeader, workspace);
    return fetch(url, { ...init, headers });
  }, [workspace]);
}
