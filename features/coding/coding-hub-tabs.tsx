"use client";

import { useState } from "react";
import type { ProblemMetadata } from "@/lib/coding/schema";
import { cn } from "@/lib/utils";
import { CodingAnalyticsPanel } from "./coding-analytics-panel";
import { ReferenceCatalog } from "./reference-catalog";

export function CodingHubTabs({ items }: { items: ProblemMetadata[] }) {
  const [tab, setTab] = useState<"analytics" | "catalog">("analytics");

  return (
    <div className="space-y-3">
      <div
        role="tablist"
        aria-label="Coding Hub sections"
        className="inline-flex rounded-[8px] border bg-muted/40 p-1 text-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "analytics"}
          onClick={() => setTab("analytics")}
          className={cn(
            "min-h-[34px] rounded-[6px] px-3 font-medium transition-colors",
            tab === "analytics"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Analytics &amp; Improvement
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "catalog"}
          onClick={() => setTab("catalog")}
          className={cn(
            "min-h-[34px] rounded-[6px] px-3 font-medium transition-colors",
            tab === "catalog"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Reference Catalog ({items.length})
        </button>
      </div>

      {tab === "analytics" ? (
        <CodingAnalyticsPanel />
      ) : (
        <ReferenceCatalog items={items} />
      )}
    </div>
  );
}
