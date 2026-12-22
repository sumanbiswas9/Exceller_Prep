"use client";

import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function EnglishError({ reset }: { reset: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-4 p-6">
        <div className="flex items-center gap-2 text-destructive">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-base font-semibold">English module error</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          This communication section hit an error. Your completed attempts remain saved.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={reset}>Try again</Button>
          <Link href="/english" className={buttonVariants({ variant: "outline" })}>
            English hub
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
