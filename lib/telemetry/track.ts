"use client";

/**
 * Tiny non-blocking batched client telemetry tracker.
 * Anonymous visitor UUID + 30-min idle session ID (zero PII).
 * Flushes max 20 events every 10s or on visibilitychange via navigator.sendBeacon.
 */
export interface TelemetryEvent {
  type:
    | "page_view"
    | "module_start"
    | "module_complete"
    | "coding_run"
    | "coding_submit"
    | "token_exhausted"
    | "client_error";
  route: string;
  meta?: Record<string, string | number | boolean>;
  ts: string;
}

const MAX_BATCH = 20;
const FLUSH_INTERVAL_MS = 10_000;
const SESSION_IDLE_MS = 30 * 60 * 1000;

let queue: TelemetryEvent[] = [];
let flushTimer: number | null = null;
let listenersBound = false;

function getVisitorId(): string {
  try {
    const key = "exceller_anon_vid";
    let id = window.localStorage.getItem(key);
    if (!id) {
      id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `v_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return "anon";
  }
}

function getSessionId(): string {
  try {
    const key = "exceller_anon_sid";
    const tsKey = "exceller_anon_sid_ts";
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem(tsKey) ?? "0");
    let sid = window.sessionStorage.getItem(key);
    if (!sid || !last || now - last > SESSION_IDLE_MS) {
      sid =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `s_${now}_${Math.random().toString(36).slice(2, 8)}`;
      window.sessionStorage.setItem(key, sid);
    }
    window.sessionStorage.setItem(tsKey, String(now));
    return sid;
  } catch {
    return "anon";
  }
}

export function flushTelemetry(): void {
  if (typeof window === "undefined" || queue.length === 0) return;
  const batch = queue.splice(0, MAX_BATCH);
  const payload = JSON.stringify({
    visitorId: getVisitorId(),
    sessionId: getSessionId(),
    events: batch,
  });

  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    const blob = new Blob([payload], { type: "application/json" });
    const sent = navigator.sendBeacon("/api/events", blob);
    if (sent) return;
  }

  void fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

export function track(
  type: TelemetryEvent["type"],
  route: string,
  meta?: Record<string, string | number | boolean>
): void {
  if (typeof window === "undefined") return;
  queue.push({ type, route: route.slice(0, 120), meta, ts: new Date().toISOString() });

  if (!listenersBound) {
    listenersBound = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushTelemetry();
    });
  }

  if (queue.length >= MAX_BATCH) {
    flushTelemetry();
    return;
  }

  if (flushTimer === null) {
    flushTimer = window.setTimeout(() => {
      flushTimer = null;
      flushTelemetry();
    }, FLUSH_INTERVAL_MS);
  }
}
