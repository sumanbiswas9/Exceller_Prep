"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

const BubbleMemoryClient = dynamic(
  () => import("./bubble-memory").then((mod) => mod.BubbleMemory),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[420px] w-full rounded-lg" />
      </div>
    ),
  }
);

export function BubbleLoader() {
  return <BubbleMemoryClient />;
}
