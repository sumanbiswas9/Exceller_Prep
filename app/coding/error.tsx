"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function CodingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Coding module error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg py-12">
      <Card>
        <CardContent className="flex flex-col items-start gap-4 p-6">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
            <h1 className="text-base font-semibold">Coding workspace failed to load</h1>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            An unexpected error interrupted this coding session. Your autosaved code remains stored locally in this browser.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={reset}>Try again</Button>
            <Link href="/coding" className={buttonVariants({ variant: "outline" })}>
              Return to Coding Hub
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
