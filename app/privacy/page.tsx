import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { APP_VERSION } from "@/lib/app-meta";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-[760px] space-y-5">
      <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
        <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        Dashboard
      </Link>

      <div className="space-y-1 border-b pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">Privacy &amp; Data Notice</h1>
        <p className="text-sm text-muted-foreground">
          Exceller Prep v{APP_VERSION} · Local-first practice platform with privacy-minimal telemetry.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Progress stored in your browser</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            Scores, attempt history, streaks, adaptive ratings, and code drafts are stored locally in your browser (`localStorage` and `IndexedDB`). Clearing browser data permanently erases local progress — use <strong>Export JSON</strong> on the Progress page to save backups.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Server processing &amp; IP privacy</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            Requests to AI generation, AI evaluation, or sandboxed code execution pass through server-side route handlers so API keys never reach your browser.
          </p>
          <p>
            Rate-limiting and anonymous telemetry store only a salted HMAC hash of your IP plus a truncated prefix (`/24` for IPv4, `/48` for IPv6). Raw events are retained up to 30 days; aggregated rollups up to 1 year.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Third-party code execution &amp; AI</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            Do not paste passwords, tokens, or personal data into coding prompts or writing exercises. Generated Round 4 AI requests receive only the target language, required method signature, and your prompt text.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
