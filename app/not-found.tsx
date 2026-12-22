import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-12">
      <Card>
        <CardContent className="flex flex-col items-start gap-4 p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground tabular-nums">
            404
          </p>
          <h1 className="text-xl font-semibold tracking-tight">Page not found</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            The requested assessment route does not exist or has been moved.
          </p>
          <Link href="/" className={buttonVariants({ variant: "default" })}>
            Go to dashboard
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
