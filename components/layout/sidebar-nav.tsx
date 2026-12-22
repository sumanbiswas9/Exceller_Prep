"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Brain,
  Code2,
  Cpu,
  Flame,
  History,
  LayoutDashboard,
  MessageSquarePlus,
  MessageSquareText,
  Monitor,
  Moon,
  Sun,
  Terminal,
} from "lucide-react";
import { APP_VERSION, shouldCollapseSidebar } from "@/lib/app-meta";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useMounted } from "@/hooks/use-mounted";
import { useStreak } from "@/hooks/use-streak";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const NAV_ITEMS = [
  { label: "Home", href: "/", icon: LayoutDashboard },
  { label: "English", href: "/english", icon: MessageSquareText },
  { label: "Cognitive", href: "/cognitive", icon: Brain },
  { label: "AI Literacy", href: "/ai-literacy", icon: Cpu },
  { label: "Technical", href: "/technical", icon: Code2 },
  { label: "Coding", href: "/coding", icon: Terminal },
  { label: "Progress", href: "/history", icon: History },
] as const;

export function SidebarNav() {
  const pathname = usePathname();
  const mounted = useMounted();
  const { mode, label, cycleTheme } = useAppTheme();
  const { currentStreak, bestStreak } = useStreak();

  // Keep full desktop sidebar expanded across all routes
  const collapsed = shouldCollapseSidebar(pathname);
  const ThemeIcon = mode === "dark" ? Moon : mode === "light" ? Sun : Monitor;

  return (
    <aside
      aria-label="Primary sidebar"
      data-collapsed={collapsed ? "true" : "false"}
      className={cn(
        "hidden shrink-0 flex-col border-r bg-card transition-[width] duration-150 md:flex md:w-16",
        collapsed ? "lg:w-16" : "lg:w-[240px]"
      )}
    >
      <div className="flex h-14 items-center border-b px-3 lg:px-4">
        <Link
          href="/"
          title="Exceller Prep"
          className="flex items-center gap-2.5 rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-primary text-primary-foreground">
            <Activity className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          {!collapsed ? (
            <span className="hidden text-sm font-semibold tracking-tight lg:inline">
              Exceller Prep
            </span>
          ) : null}
        </Link>
      </div>

      <nav className="flex-1 space-y-1 p-2 lg:p-2.5" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex min-h-[44px] items-center justify-center gap-2.5 rounded-[6px] px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                !collapsed ? "lg:justify-start lg:px-3" : "",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {!collapsed ? (
                <span className="hidden truncate lg:inline">{item.label}</span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Pinned shell footer visible on EVERY route (including collapsed icon rail) */}
      <div className="mt-auto space-y-1.5 border-t p-2 lg:p-2.5">
        <div
          data-testid="sidebar-streak"
          title={
            mounted
              ? `Streak: ${currentStreak} day(s) · Best: ${bestStreak} day(s)`
              : "Streak"
          }
          className={cn(
            "flex min-h-[40px] items-center justify-center gap-2 rounded-[6px] border bg-muted/40 px-2 py-1.5 text-xs font-medium tabular-nums",
            !collapsed ? "lg:justify-start lg:px-3" : ""
          )}
        >
          <Flame className="h-4 w-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden="true" />
          <span className={cn(!collapsed ? "lg:hidden" : "inline")}>
            {mounted ? currentStreak : 0}
          </span>
          {!collapsed ? (
            <span className="hidden truncate lg:inline">
              {mounted ? `${currentStreak} day streak` : "0 day streak"}
            </span>
          ) : null}
        </div>

        <Button
          variant="outline"
          size="default"
          data-testid="sidebar-theme-toggle"
          onClick={cycleTheme}
          title={mounted ? `Theme: ${label} (click to switch)` : "Toggle theme"}
          aria-label={mounted ? `Switch theme (current: ${label})` : "Toggle color theme"}
          className={cn(
            "min-h-[44px] w-full justify-center gap-2 px-2",
            !collapsed ? "lg:justify-start lg:px-3" : ""
          )}
        >
          {mounted ? (
            <ThemeIcon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Monitor className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          )}
          {!collapsed ? (
            <span className="hidden text-xs lg:inline">
              {mounted ? `Theme: ${label}` : "Theme"}
            </span>
          ) : null}
        </Button>

        <Link
          href="/feedback"
          title="Feedback & complaints"
          aria-current={pathname.startsWith("/feedback") ? "page" : undefined}
          className={cn(
            "flex min-h-[38px] w-full items-center justify-center gap-2 rounded-[6px] px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            !collapsed ? "lg:justify-start lg:px-3" : "",
            pathname.startsWith("/feedback")
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          )}
        >
          <MessageSquarePlus className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {!collapsed ? <span className="hidden lg:inline">Feedback</span> : null}
        </Link>

        <div
          className={cn(
            "flex items-center justify-center gap-2 pt-0.5 text-[10px] tabular-nums text-muted-foreground/80",
            !collapsed ? "lg:justify-between lg:px-3" : ""
          )}
        >
          <span title={`App version ${APP_VERSION}`}>v{APP_VERSION}</span>
          {!collapsed ? (
            <Link
              href="/privacy"
              className="hidden hover:text-foreground hover:underline lg:inline"
            >
              Privacy
            </Link>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
