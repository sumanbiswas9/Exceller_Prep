"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, Send } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";

type Category = "feedback" | "bug" | "complaint" | "suggestion";

const CATEGORIES: Array<{ id: Category; label: string }> = [
  { id: "feedback", label: "General Feedback" },
  { id: "bug", label: "Bug Report" },
  { id: "complaint", label: "Complaint" },
  { id: "suggestion", label: "Suggestion" },
];

const AREA_OPTIONS = [
  { value: "/", label: "Dashboard / Home" },
  { value: "/english", label: "English Communication" },
  { value: "/cognitive", label: "Cognitive Games (Motion / Bubble)" },
  { value: "/ai-literacy", label: "AI Literacy MCQs" },
  { value: "/technical", label: "Technical Assessment MCQs" },
  { value: "/coding/problem-solving", label: "Coding — Problem Solving" },
  { value: "/coding/debugging", label: "Coding — Debugging (Round 3)" },
  { value: "/coding/ai-assisted", label: "Coding — AI-Assisted (Round 4)" },
  { value: "/history", label: "Progress / Analytics" },
  { value: "/feedback", label: "Other" },
] as const;

export function FeedbackForm() {
  const [category, setCategory] = useState<Category>("feedback");
  const [route, setRoute] = useState<string>("/");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || message.trim().length < 5) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          route,
          message: message.trim(),
          contact: contact.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not send feedback. Please retry.");
        return;
      }
      setSubmittedId(data.id ?? "submitted");
      setMessage("");
      setContact("");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[720px] space-y-4">
      <PageHeader
        eyebrow="Support"
        title="Feedback & Complaints"
        description="Report a bug, share a complaint, or suggest an improvement. Submissions go straight to the admin review inbox."
        actions={
          <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Dashboard
          </Link>
        }
      />

      {submittedId ? (
        <Card>
          <CardHeader className="text-left">
            <div className="flex items-center gap-2 text-success">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <CardTitle className="text-base">Submission received</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Thank you — your report has been logged for review. Reference ID:{" "}
              <span className="font-mono text-foreground">{submittedId}</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setSubmittedId(null)}>
              Send another
            </Button>
            <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Back to dashboard
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-5">
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Type</label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((item) => {
                    const active = category === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCategory(item.id)}
                        className={cn(
                          "min-h-[38px] rounded-[6px] border px-3 text-xs font-medium transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-background text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="fb-area" className="text-xs font-medium text-foreground">
                    Affected section
                  </label>
                  <select
                    id="fb-area"
                    value={route}
                    onChange={(e) => setRoute(e.target.value)}
                    className="h-10 w-full rounded-[6px] border bg-background px-3 text-sm sm:text-xs"
                  >
                    {AREA_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="fb-contact" className="text-xs font-medium text-foreground">
                    Contact email <span className="text-muted-foreground">(optional)</span>
                  </label>
                  <input
                    id="fb-contact"
                    type="text"
                    maxLength={120}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="Only if you want a reply"
                    className="h-10 w-full rounded-[6px] border bg-background px-3 text-sm sm:text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="fb-message" className="font-medium text-foreground">
                    Details
                  </label>
                  <span className="tabular-nums text-[11px] text-muted-foreground">
                    {message.length}/1500
                  </span>
                </div>
                <textarea
                  id="fb-message"
                  rows={5}
                  required
                  minLength={5}
                  maxLength={1500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe what happened, the complaint, or how we can improve…"
                  className="w-full rounded-[6px] border bg-background p-3 text-sm leading-relaxed"
                />
              </div>

              {error ? (
                <p className="rounded-[6px] border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-muted-foreground">
                  Do not include passwords or sensitive personal information.
                </p>
                <Button
                  type="submit"
                  disabled={busy || message.trim().length < 5}
                  className="gap-1.5"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-4 w-4" aria-hidden="true" />
                  )}
                  Submit
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
