"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Brain,
  History,
  LayoutDashboard,
  MessageSquareText,
  Terminal,
} from "lucide-react";
import { isFocusRoute } from "@/lib/app-meta";
import { cn } from "@/lib/utils";

const TAB_ITEMS = [
  { label: "Home", href: "/", icon: LayoutDashboard },
  { label: "English", href: "/english", icon: MessageSquareText },
  { label: "Cognitive", href: "/cognitive", icon: Brain },
  { label: "Coding", href: "/coding", icon: Terminal },
  { label: "Progress", href: "/history", icon: History },
] as const;

export function BottomTabBar() {
  const pathname = usePathname();
  if (isFocusRoute(pathname)) return null;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-safe md:hidden"
    >
      <div className="grid grid-cols-5">
        {TAB_ITEMS.map((item) => {
          const isActive =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                isActive ? "text-primary" : "text-muted-foreground"
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
