"use client";

import { Building2Icon, CheckIcon, ChevronsUpDownIcon, StarIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Workspace } from "@/lib/workspaces";

export function WorkspaceSwitcher({ active, options, defaultId }: {
  active: Workspace;
  options: Workspace[];
  defaultId: string;
}) {
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function select(id: string) {
    if (id === active.id || pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "switch", id }),
      });
      if (response.ok) {
        window.location.replace(pathname);
        return;
      }
      setError("Couldn’t switch workspaces. Try again.");
    } catch {
      setError("Couldn’t switch workspaces. Try again.");
    }
    setPending(false);
  }

  return (
    <div className="relative min-w-0">
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" disabled={pending} aria-label={`Switch workspace, currently ${active.name}`} className="max-w-[48vw] sm:max-w-64" />}>
          <Building2Icon aria-hidden="true" className="text-brand" />
          <span className="truncate">{active.name}</span>
          <ChevronsUpDownIcon aria-hidden="true" className="size-3 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-64 max-w-[calc(100vw-2rem)]">
          {options.map(({ id, name }) => (
            <DropdownMenuItem key={id} onClick={() => void select(id)}>
              {id === active.id ? <CheckIcon aria-label="Current" /> : <span className="size-4 shrink-0" />}
              <span className="min-w-0 flex-1 truncate">{name}</span>
              {id === defaultId && <StarIcon aria-label="Default" className="size-3 text-muted-foreground" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {error && <p role="alert" className="absolute top-full mt-2 w-56 rounded-md border bg-popover p-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}
