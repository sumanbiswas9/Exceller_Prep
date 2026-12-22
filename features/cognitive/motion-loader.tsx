"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

const MotionChallengeClient = dynamic(
  () => import("./motion-challenge").then((mod) => mod.MotionChallenge),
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

export function MotionLoader() {
  return <MotionChallengeClient />;
}
