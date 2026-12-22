"use client";

import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function CognitiveError({ reset }: { reset: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-4 p-6">
        <div className="flex items-center gap-2 text-destructive">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-base font-semibold">Cognitive module error</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          The active test could not render. Your prior completed rounds remain saved.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={reset}>Try again</Button>
          <Link href="/cognitive" className={buttonVariants({ variant: "outline" })}>
            Cognitive hub
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
