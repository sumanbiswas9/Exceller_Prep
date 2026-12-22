"use client";

import Link from "next/link";
import { Activity, Flame, Monitor, Moon, Sun } from "lucide-react";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useMounted } from "@/hooks/use-mounted";
import { useStreak } from "@/hooks/use-streak";
import { Button } from "@/components/ui/button";

export function TopBar() {
  const { mode, label, cycleTheme } = useAppTheme();
  const { currentStreak, bestStreak } = useStreak();
  const mounted = useMounted();
  const ThemeIcon = mode === "dark" ? Moon : mode === "light" ? Sun : Monitor;

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card px-4 pt-safe md:hidden">
      <Link
        href="/"
        className="flex items-center gap-2 rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-primary text-primary-foreground">
          <Activity className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="text-sm font-semibold tracking-tight">Exceller Prep</span>
      </Link>

      <div className="flex items-center gap-1.5">
        <div
          data-testid="topbar-streak"
          title={
            mounted
              ? `Streak: ${currentStreak} day(s) · Best: ${bestStreak} day(s)`
              : "Streak"
          }
          className="flex min-h-[36px] items-center gap-1 rounded-full border bg-muted/40 px-2.5 text-xs font-medium tabular-nums"
        >
          <Flame className="h-3.5 w-3.5 text-warning" strokeWidth={1.75} aria-hidden="true" />
          <span>{mounted ? currentStreak : 0}</span>
        </div>

        <Button
          variant="ghost"
          size="icon"
          data-testid="topbar-theme-toggle"
          onClick={cycleTheme}
          title={mounted ? `Theme: ${label}` : "Toggle theme"}
          aria-label={mounted ? `Switch theme (current: ${label})` : "Toggle color theme"}
          className="min-h-[44px] min-w-[44px]"
        >
          {mounted ? (
            <ThemeIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Monitor className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </Button>
      </div>
    </header>
  );
}
