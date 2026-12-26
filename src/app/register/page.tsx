import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthScreen } from "@/features/auth/auth-screen";
import { RegisterForm } from "@/features/auth/register-form";
import { currentUser } from "@/server/auth/http";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await currentUser()) redirect("/workspace");
  return (
    <AuthScreen title="Create account" description="Set up your Mai Balance workspace.">
      <RegisterForm />
      <p className="mt-5 text-center text-sm text-muted-foreground">
        Already have an account? <Link className="font-medium text-foreground underline underline-offset-4" href="/login">Sign in</Link>
      </p>
    </AuthScreen>
  );
}
