"use client";

import { AlertCircleIcon, Loader2Icon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: fields.get("name"), email: fields.get("email"), password: fields.get("password") }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        setError(body?.error ?? "Couldn’t create your account. Try again.");
        return;
      }
      window.location.replace("/workspace");
    } catch {
      setError("Couldn’t create your account. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="mt-8 grid gap-4">
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
          <AlertCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="register-name">Your name</Label>
        <Input id="register-name" name="name" autoComplete="name" className="h-9" maxLength={80} required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="register-email">Email</Label>
        <Input id="register-email" name="email" type="email" autoComplete="username" placeholder="you@example.com" className="h-9" maxLength={254} required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="register-password">Password</Label>
        <Input id="register-password" name="password" type="password" autoComplete="new-password" className="h-9" minLength={15} maxLength={256} aria-describedby="register-password-help" required />
        <p id="register-password-help" className="text-xs text-muted-foreground">Use at least 15 characters.</p>
      </div>
      <Button type="submit" size="lg" className="mt-1 h-9" disabled={pending}>
        {pending && <Loader2Icon aria-hidden="true" className="animate-spin" />}
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
