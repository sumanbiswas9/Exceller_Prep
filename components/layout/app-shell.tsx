"use client";

import { usePathname } from "next/navigation";
import { OfflineBanner } from "@/components/ui/offline-banner";
import { PageViewTracker } from "@/components/telemetry/page-view-tracker";
import { cn } from "@/lib/utils";
import { BottomTabBar } from "./bottom-tab-bar";
import { SidebarNav } from "./sidebar-nav";
import { TopBar } from "./top-bar";

const FULL_WIDTH_PREFIXES = [
  "/coding/problem-solving",
  "/coding/debugging",
  "/coding/ai-assisted",
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isFullWidth = FULL_WIDTH_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  return (
    <div className="flex min-h-[100dvh] w-full overflow-x-hidden bg-background">
      <SidebarNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <OfflineBanner />
        <PageViewTracker />
        <main
          className={cn(
            "w-full flex-1",
            isFullWidth
              ? "max-w-none px-2 py-2 pb-20 md:px-3 md:py-2.5 md:pb-2.5"
              : "mx-auto max-w-[1440px] px-4 py-3 pb-20 md:px-5 md:py-4 md:pb-6 lg:px-6 lg:py-4"
          )}
        >
          {children}
        </main>
        <BottomTabBar />
      </div>
    </div>
  );
}
