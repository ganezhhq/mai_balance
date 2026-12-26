import type { ReactNode } from "react";
import { Brand, BrandName } from "@/components/brand";

export function AuthScreen({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="pt-safe pb-safe px-safe grid min-h-dvh grid-cols-1 lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Brand />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>
          {children}
        </div>
      </div>
      <div className="relative hidden overflow-hidden border-l bg-sidebar lg:block">
        <div
          aria-hidden="true"
          className="absolute inset-0 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:20px_20px] opacity-70"
        />
        <div className="relative flex h-full flex-col justify-center px-14">
          <BrandName className="block text-sm font-semibold tracking-tight" />
          <h2 className="mt-3 max-w-md text-3xl font-semibold tracking-tight text-balance">Your workspace</h2>
        </div>
      </div>
    </main>
  );
}
