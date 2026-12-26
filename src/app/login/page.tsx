import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthScreen } from "@/features/auth/auth-screen";
import { LoginForm } from "@/features/auth/login-form";
import { currentUser } from "@/server/auth/http";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/workspace");

  return (
    <AuthScreen title="Welcome back" description="Sign in to your workspace.">
      <LoginForm />
      <p className="mt-5 text-center text-sm text-muted-foreground">
        New to Mai Balance? <Link className="font-medium text-foreground underline underline-offset-4" href="/register">Create account</Link>
      </p>
    </AuthScreen>
  );
}
