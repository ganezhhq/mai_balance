"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";

export function useFinanceSave() {
  const workspaceFetch = useWorkspaceFetch();
  const router = useRouter();
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function clear() {
    setError("");
    setNotice("");
  }

  async function save(path: string, method: string, data: object, message: string, onSuccess?: () => void) {
    if (inFlight.current || refreshing) return;
    inFlight.current = true;
    setSaving(true);
    clear();
    try {
      const response = await workspaceFetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        setError(body?.error ?? "Couldn’t save the update. Try again.");
        if (response.status === 409 || response.status === 404) refresh(() => router.refresh());
        return;
      }
      onSuccess?.();
      setNotice(message);
      refresh(() => router.refresh());
    } catch {
      setError("Couldn’t save the update. Try again.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return { save, clear, busy: saving || refreshing, error, notice };
}
