# Operations Runbook — Capgemini Exceller Practice Platform

## 1. Gemini Quota Exhausted / High Demand (429 / 503)
- **Automatic mitigation:** Failover chain (`gemini-3.1-flash-lite` → fallbacks) + circuit breaker (`open` after 4 consecutive failures, `30s` cooldown) + verified offline fallback bank.
- **Manual action:** Toggle `ai_generation` or `assistant` off via `/admin` feature flags; verify `GEMINI_DAILY_CAP` and billing in Google AI Studio.

## 2. Code Judge Outage (OnlineCompiler.io / Judge0)
- **Automatic mitigation:** Requests fail cleanly with a retry prompt; failed runs are never counted as Wrong Answer.
- **Manual action:** Check `GET /api/ready` for provider status. Temporarily disable `run`/`submit` flags in `/admin` or swap `JUDGE0_BASE_URL` / `JUDGE0_API_KEY` to backup Judge0 CE instance.

## 3. Redis Unavailable (Upstash)
- **Automatic mitigation:** Adapter degrades gracefully to per-instance in-memory fallback with default feature flags.
- **Manual action:** Inspect `UPSTASH_REDIS_REST_URL` status and `GET /api/ready`.

## 4. Abuse / Burst Traffic Detected
- Inspect masked IP hashes and truncated `/24` or `/48` ranges in `/admin`.
- Lower `GEMINI_RATE_LIMIT_PER_MIN` or enable `maintenance` mode temporarily if needed.
- Never trust client-supplied IP headers; ensure Vercel forwards `x-vercel-forwarded-for`.

## 5. Secret Rotation
- Rotate `GEMINI_API_KEY`, `JUDGE0_API_KEY`, `IP_HASH_SECRET`, `ATTEMPT_TOKEN_SECRET`, and `ADMIN_SESSION_SECRET` in Vercel Environment Variables and redeploy. Rotating `ADMIN_SESSION_SECRET` immediately invalidates all active admin cookies.

## 6. Deployment Rollback
- On Vercel, promote the previous green deployment under **Deployments → Instant Rollback**.
- All Zustand progress store migrations (`v1 → v2 → v3`) are strictly additive and backward compatible.
