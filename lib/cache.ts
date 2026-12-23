import { openDB, type IDBPDatabase } from "idb";
import { CACHE_TTL_MS } from "./constants";

const DB_NAME = "capgemini-exceller-cache";
const DB_VERSION = 2;
const STORE_NAME = "generated_sets";
const FALLBACK_PREFIX = "exceller_cache_v2:";
const MAX_CACHE_ENTRIES = 40;

export interface CachedPayload<T> {
  key: string;
  data: T;
  source: "gemini" | "fallback";
  createdAt: number;
  lastAccessedAt: number;
  expiresAt: number;
}

let dbPromise: Promise<IDBPDatabase | null> | null = null;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

async function getDb(): Promise<IDBPDatabase | null> {
  if (!isBrowser() || typeof indexedDB === "undefined") {
    return null;
  }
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

export function buildCacheKey(
  moduleKey: string,
  topic: string,
  difficulty: number
): string {
  const normTopic = topic.trim().toLowerCase().replace(/\s+/g, "-") || "default";
  const prefix = moduleKey.startsWith("english-") ? "v4" : "v3";
  return `${prefix}:${moduleKey}:${normTopic}:d${difficulty}`;
}

export async function getCachedSet<T>(key: string): Promise<CachedPayload<T> | null> {
  const now = Date.now();
  const db = await getDb();

  if (db) {
    try {
      const record = (await db.get(STORE_NAME, key)) as CachedPayload<T> | undefined;
      if (!record) return null;
      if (record.expiresAt <= now) {
        await db.delete(STORE_NAME, key);
        return null;
      }
      const touched: CachedPayload<T> = { ...record, lastAccessedAt: now };
      void db.put(STORE_NAME, touched).catch(() => {});
      return touched;
    } catch {
      // Fall through to localStorage fallback
    }
  }

  if (isBrowser()) {
    try {
      const raw = window.localStorage.getItem(FALLBACK_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CachedPayload<T>;
      if (!parsed || parsed.expiresAt <= now) {
        window.localStorage.removeItem(FALLBACK_PREFIX + key);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  return null;
}

async function evictLruEntries(db: IDBPDatabase, now: number): Promise<void> {
  try {
    const all = (await db.getAll(STORE_NAME)) as CachedPayload<unknown>[];
    const expired = all.filter((entry) => entry.expiresAt <= now);
    for (const entry of expired) {
      await db.delete(STORE_NAME, entry.key);
    }

    const active = all.filter((entry) => entry.expiresAt > now);
    if (active.length <= MAX_CACHE_ENTRIES) return;

    active.sort((a, b) => (a.lastAccessedAt ?? a.createdAt) - (b.lastAccessedAt ?? b.createdAt));
    const overflow = active.length - MAX_CACHE_ENTRIES;
    for (let i = 0; i < overflow; i++) {
      const victim = active[i];
      if (victim) {
        await db.delete(STORE_NAME, victim.key);
      }
    }
  } catch {
    // Best-effort LRU eviction
  }
}

export async function setCachedSet<T>(
  key: string,
  data: T,
  source: "gemini" | "fallback",
  ttlMs = CACHE_TTL_MS
): Promise<void> {
  const now = Date.now();
  const record: CachedPayload<T> = {
    key,
    data,
    source,
    createdAt: now,
    lastAccessedAt: now,
    expiresAt: now + ttlMs,
  };

  const db = await getDb();
  if (db) {
    try {
      await db.put(STORE_NAME, record);
      await evictLruEntries(db, now);
      return;
    } catch {
      // Fall through to localStorage fallback
    }
  }

  if (isBrowser()) {
    try {
      window.localStorage.setItem(FALLBACK_PREFIX + key, JSON.stringify(record));
    } catch {
      // Ignore quota errors gracefully
    }
  }
}

export async function deleteCachedSet(key: string): Promise<void> {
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

export async function clearAllCachedSets(): Promise<void> {
  const db = await getDb();
  if (db) {
    try {
      await db.clear(STORE_NAME);
    } catch {
      // Ignore
    }
  }
  if (isBrowser()) {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && (k.startsWith(FALLBACK_PREFIX) || k.startsWith("exceller_cache_v1:"))) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        window.localStorage.removeItem(k);
      }
    } catch {
      // Ignore
    }
  }
}
