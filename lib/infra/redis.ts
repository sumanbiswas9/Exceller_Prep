/**
 * Lightweight zero-dependency Upstash-style REST Redis adapter.
 * Automatically falls back to an in-memory Map in local dev when
 * UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not configured.
 */

export interface RedisAdapter {
  readonly kind: "upstash" | "memory";
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options?: { ex?: number; nx?: boolean }): Promise<boolean>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
  del(key: string): Promise<void>;
  lpush(key: string, value: string): Promise<void>;
  ltrim(key: string, start: number, stop: number): Promise<void>;
  lrange(key: string, start: number, stop: number): Promise<string[]>;
  ping(): Promise<{ ok: boolean; latencyMs: number }>;
}

interface MemEntry {
  value: string;
  expiresAt: number | null;
}

class MemoryRedis implements RedisAdapter {
  readonly kind = "memory" as const;
  private store = new Map<string, MemEntry>();
  private lists = new Map<string, string[]>();

  private readAlive(key: string): string | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async get(key: string): Promise<string | null> {
    return this.readAlive(key);
  }

  async set(key: string, value: string, options?: { ex?: number; nx?: boolean }): Promise<boolean> {
    if (options?.nx && this.readAlive(key) !== null) return false;
    const expiresAt = options?.ex ? Date.now() + options.ex * 1000 : null;
    this.store.set(key, { value, expiresAt });
    return true;
  }

  async incr(key: string): Promise<number> {
    const cur = this.readAlive(key);
    const next = (cur ? Number(cur) || 0 : 0) + 1;
    const existing = this.store.get(key);
    this.store.set(key, {
      value: String(next),
      expiresAt: existing?.expiresAt ?? null,
    });
    return next;
  }

  async expire(key: string, seconds: number): Promise<void> {
    const entry = this.store.get(key);
    if (entry) {
      entry.expiresAt = Date.now() + seconds * 1000;
    }
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
    this.lists.delete(key);
  }

  async lpush(key: string, value: string): Promise<void> {
    const arr = this.lists.get(key) ?? [];
    arr.unshift(value);
    this.lists.set(key, arr);
  }

  async ltrim(key: string, start: number, stop: number): Promise<void> {
    const arr = this.lists.get(key);
    if (!arr) return;
    this.lists.set(key, arr.slice(start, stop + 1));
  }

  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    const arr = this.lists.get(key) ?? [];
    return arr.slice(start, stop + 1);
  }

  async ping(): Promise<{ ok: boolean; latencyMs: number }> {
    return { ok: true, latencyMs: 0 };
  }

  reset(): void {
    this.store.clear();
    this.lists.clear();
  }
}

class UpstashRestRedis implements RedisAdapter {
  readonly kind = "upstash" as const;
  private url: string;
  private token: string;

  constructor(url: string, token: string) {
    this.url = url.replace(/\/+$/, "");
    this.token = token;
  }

  private async cmd<T>(args: (string | number)[]): Promise<T> {
    const controller = new AbortController();
    const timeout = globalThis.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(this.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
      const json = (await res.json()) as { result: T; error?: string };
      if (json.error) throw new Error(json.error);
      return json.result;
    } finally {
      globalThis.clearTimeout(timeout);
    }
  }

  async get(key: string): Promise<string | null> {
    return this.cmd<string | null>(["GET", key]);
  }

  async set(key: string, value: string, options?: { ex?: number; nx?: boolean }): Promise<boolean> {
    const args: (string | number)[] = ["SET", key, value];
    if (options?.ex) args.push("EX", options.ex);
    if (options?.nx) args.push("NX");
    const result = await this.cmd<string | null>(args);
    return result === "OK";
  }

  async incr(key: string): Promise<number> {
    return this.cmd<number>(["INCR", key]);
  }

  async expire(key: string, seconds: number): Promise<void> {
    await this.cmd<number>(["EXPIRE", key, seconds]);
  }

  async del(key: string): Promise<void> {
    await this.cmd<number>(["DEL", key]);
  }

  async lpush(key: string, value: string): Promise<void> {
    await this.cmd<number>(["LPUSH", key, value]);
  }

  async ltrim(key: string, start: number, stop: number): Promise<void> {
    await this.cmd<string>(["LTRIM", key, start, stop]);
  }

  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    return this.cmd<string[]>(["LRANGE", key, start, stop]);
  }

  async ping(): Promise<{ ok: boolean; latencyMs: number }> {
    const t0 = Date.now();
    try {
      await this.cmd<string>(["PING"]);
      return { ok: true, latencyMs: Date.now() - t0 };
    } catch {
      return { ok: false, latencyMs: Date.now() - t0 };
    }
  }
}

let singleton: RedisAdapter | null = null;
const memoryFallback = new MemoryRedis();

export function getRedis(): RedisAdapter {
  if (singleton) return singleton;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    singleton = new UpstashRestRedis(url, token);
  } else {
    singleton = memoryFallback;
  }
  return singleton;
}

export function resetMemoryRedisForTests(): void {
  memoryFallback.reset();
}
