"use client";

import { openDB, type IDBPDatabase } from "idb";
import type { CodingLanguage } from "./config";

const DB_NAME = "capgemini-exceller-coding";
const DB_VERSION = 1;
const STORE_NAME = "autosaves";
const FALLBACK_PREFIX = "exceller_code_v1:";

export interface AutosavedCodeRecord {
  key: string;
  attemptId: string;
  problemId: string;
  language: CodingLanguage;
  code: string;
  updatedAt: number;
}

let dbPromise: Promise<IDBPDatabase | null> | null = null;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

async function getDb(): Promise<IDBPDatabase | null> {
  if (!isBrowser() || typeof indexedDB === "undefined") return null;
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "key" });
        }
      },
    }).catch(() => null);
  }
  try {
    return await dbPromise;
  } catch {
    return null;
  }
}

export function buildAutosaveKey(
  attemptId: string,
  problemId: string,
  language: CodingLanguage
): string {
  return `${attemptId}:${problemId}:${language}`;
}

export async function saveCodeDraft(
  attemptId: string,
  problemId: string,
  language: CodingLanguage,
  code: string
): Promise<void> {
  const key = buildAutosaveKey(attemptId, problemId, language);
  const record: AutosavedCodeRecord = {
    key,
    attemptId,
    problemId,
    language,
    code,
    updatedAt: Date.now(),
  };

  const db = await getDb();
  if (db) {
    try {
      await db.put(STORE_NAME, record);
      return;
    } catch {
      // Fall through to localStorage
    }
  }

  if (isBrowser()) {
    try {
      window.localStorage.setItem(FALLBACK_PREFIX + key, JSON.stringify(record));
    } catch {
      // Ignore quota errors
    }
  }
}

export async function loadCodeDraft(
  attemptId: string,
  problemId: string,
  language: CodingLanguage
): Promise<string | null> {
  const key = buildAutosaveKey(attemptId, problemId, language);
  const db = await getDb();
  if (db) {
    try {
      const record = (await db.get(STORE_NAME, key)) as AutosavedCodeRecord | undefined;
      return record ? record.code : null;
    } catch {
      // Fall through
    }
  }

  if (isBrowser()) {
    try {
      const raw = window.localStorage.getItem(FALLBACK_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AutosavedCodeRecord;
      return typeof parsed.code === "string" ? parsed.code : null;
    } catch {
      return null;
    }
  }

  return null;
}

export async function deleteCodeDraft(
  attemptId: string,
  problemId: string,
  language: CodingLanguage
): Promise<void> {
  const key = buildAutosaveKey(attemptId, problemId, language);
  const db = await getDb();
  if (db) {
    try {
      await db.delete(STORE_NAME, key);
    } catch {
      // Ignore
    }
  }
  if (isBrowser()) {
    try {
      window.localStorage.removeItem(FALLBACK_PREFIX + key);
    } catch {
      // Ignore
    }
  }
}
