import { z } from "zod";

const envSchema = z.object({
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-3.1-flash-lite"),
  GEMINI_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(10),
  GEMINI_DAILY_CAP: z.coerce.number().int().positive().default(250),
  GEMINI_DAILY_TOKEN_CAP: z.coerce.number().int().positive().default(250000),
  JUDGE0_BASE_URL: z.string().url().optional().or(z.literal("")),
  JUDGE0_API_KEY: z.string().optional(),
  JUDGE0_RAPIDAPI_HOST: z.string().optional(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional().or(z.literal("")),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  IP_HASH_SECRET: z.string().optional(),
  ATTEMPT_TOKEN_SECRET: z.string().optional(),
  ADMIN_SESSION_SECRET: z.string().optional(),
  ADMIN_EMAILS: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
});

export type ValidatedEnv = z.infer<typeof envSchema>;

export function validateRuntimeEnv(): {
  ok: boolean;
  env?: ValidatedEnv;
  issues: string[];
} {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    };
  }
  return { ok: true, env: parsed.data, issues: [] };
}
