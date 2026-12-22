import type { CodingLanguage } from "./config";
import type { DebugBug } from "./schema";

export interface DebugSessionRecord {
  sessionId: string;
  problemId: string;
  language: CodingLanguage;
  buggyCode: string;
  fixedCode: string;
  bugs: DebugBug[];
  followUp?: string;
  source: "gemini" | "authored";
  createdAt: number;
}

const TTL_MS = 2 * 60 * 60 * 1000;
const sessions = new Map<string, DebugSessionRecord>();

export function saveDebugSession(record: DebugSessionRecord): void {
  const now = Date.now();
  sessions.set(record.sessionId, record);

  if (sessions.size > 200) {
    for (const [k, v] of sessions.entries()) {
      if (now - v.createdAt > TTL_MS) sessions.delete(k);
    }
  }
}

export function getDebugSession(sessionId: string): DebugSessionRecord | null {
  const found = sessions.get(sessionId);
  if (!found) return null;
  if (Date.now() - found.createdAt > TTL_MS) {
    sessions.delete(sessionId);
    return null;
  }
  return found;
}
