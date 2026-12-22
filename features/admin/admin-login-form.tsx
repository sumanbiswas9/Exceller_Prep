"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Invalid credentials.");
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Network error. Please retry.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-sm items-center justify-center px-2">
      <Card className="w-full">
        <CardHeader className="space-y-1 text-left">
          <div className="flex items-center gap-2 text-primary">
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              Private Access
            </span>
          </div>
          <CardTitle className="text-lg">Admin Sign In</CardTitle>
          <CardDescription className="text-xs">
            Authorized operators only. Rate-limited to 5 attempts per 15 minutes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="admin-email" className="text-xs font-medium text-foreground">
                Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 w-full rounded-[6px] border bg-background px-3 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="admin-password" className="text-xs font-medium text-foreground">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full rounded-[6px] border bg-background px-3 text-sm"
              />
            </div>

            {error ? (
              <p className="rounded-[6px] border border-destructive/35 bg-destructive/10 px-2.5 py-2 text-xs text-destructive">
                {error}
              </p>
            ) : null}

            <Button type="submit" disabled={busy} className="w-full gap-1.5">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              Sign in
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
