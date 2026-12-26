"use client";

import { cn } from "cn";
import { CalendarClockIcon, ChartLineIcon, LandmarkIcon, LayoutDashboardIcon, MoonIcon, PieChartIcon, ReceiptTextIcon, RepeatIcon, SunIcon, TargetIcon, WalletIcon } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Brand } from "@/components/brand";
import { AccountMenu } from "@/components/layout/account-menu";
import { Button } from "@/components/ui/button";
import { WorkspaceContext } from "@/features/workspaces/workspace-context";
import { WorkspaceSwitcher } from "@/features/workspaces/workspace-switcher";
import type { Workspace } from "@/lib/workspaces";

const navigation = [
  { href: "/workspace", label: "Workspace", icon: LayoutDashboardIcon },
  { href: "/balance", label: "Balance", icon: WalletIcon },
  { href: "/investments", label: "Investments", icon: ChartLineIcon },
  { href: "/payments", label: "Payments", icon: ReceiptTextIcon },
  { href: "/recurring", label: "Recurring", icon: RepeatIcon },
  { href: "/plans", label: "Plans", icon: CalendarClockIcon },
  { href: "/savings-goals", label: "Savings Goals", icon: TargetIcon },
  { href: "/budgets", label: "Budgets", icon: PieChartIcon },
  { href: "/net-worth", label: "Net Worth", icon: LandmarkIcon },
];

export function WorkspaceShell({ children, name, email, workspace, options, defaultId }: {
  children: ReactNode;
  name: string;
  email: string;
  workspace: Workspace;
  options: Workspace[];
  defaultId: string;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const pathname = usePathname();
  const tabs = useRef<HTMLElement>(null);

  useEffect(() => {
    const strip = tabs.current;
    const selected = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !selected) return;
    const viewport = strip.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    if (tab.left < viewport.left || tab.right > viewport.right) {
      strip.scrollLeft += tab.left + tab.width / 2 - (viewport.left + viewport.width / 2);
    }
  }, [pathname]);

  return (
    <div className="px-safe pb-safe flex min-h-dvh w-full flex-col bg-background">
      <header className="pt-safe sticky top-0 z-30 border-b bg-background/95 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[1400px] items-center gap-3 px-3 sm:gap-5 sm:px-6 lg:px-8">
          <div className="shrink-0 sm:hidden"><Brand compact /></div>
          <div className="hidden shrink-0 sm:block"><Brand /></div>
          <WorkspaceSwitcher active={workspace} options={options} defaultId={defaultId} />
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hidden sm:inline-flex"
              aria-label="Toggle theme"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
              <MoonIcon className="dark:hidden" />
              <SunIcon className="hidden dark:block" />
            </Button>
            <AccountMenu name={name} email={email} />
          </div>
        </div>
        <nav ref={tabs} aria-label="Main navigation" className="mx-auto flex w-full max-w-[1400px] gap-1 overflow-x-auto overscroll-x-contain px-3 pt-1 sm:gap-2 sm:px-6 lg:px-8">
          {navigation.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={cn(
                "flex h-10 shrink-0 items-center gap-1.5 rounded-t-lg border-b-2 border-transparent px-2.5 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-3",
                pathname === href ? "border-brand bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon aria-hidden="true" className={cn("size-4 shrink-0", pathname === href && "text-brand")} />
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <WorkspaceContext.Provider key={workspace.id} value={workspace.id}>{children}</WorkspaceContext.Provider>
      </main>
    </div>
  );
}
