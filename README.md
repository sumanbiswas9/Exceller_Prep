# Capgemini Exceller Prep Platform

A practice platform built with **Next.js 15**, **TypeScript (strict)**, **Tailwind CSS**, and **Zustand** to prepare for the Capgemini Exceller selection process — covering English Communication, cognitive games, AI Literacy, Technical MCQs, and three sandboxed coding rounds.

Most progress stays local in the browser (`localStorage` / `IndexedDB`) so students can start practicing immediately without creating an account. Server-side route handlers keep API keys, hidden test cases, reference solutions, and admin controls off the client.

---

## Screenshots

| Dashboard | Coding Hub |
| :---: | :---: |
| ![Dashboard](assets/dashboard.png) | ![Coding Hub](assets/coding-hub.png) |

| English Communication | 3-Pane Coding IDE (AI-Assisted) |
| :---: | :---: |
| ![English Communication](assets/english.png) | ![3-Pane Coding IDE](assets/coding-ide.png) |

---

## What's Inside

### 1. English Communication (`/english`)
- **Situational Awareness (6 items)** — workplace email and scenario judgment tasks.
- **Reading Paragraph (4 passages)** — split-pane passage + questions on desktop; tabs on mobile.
- **Listening Comprehension (4 items)** — browser `SpeechSynthesis` playback with voice selector, replay limit, speed control, and optional captions (zero paid TTS).
- **Spoken Topics (2 tasks)** — 60s prep + 90s speech timer with Web Speech API live transcript and structured rubric feedback.
- **Business Writing (2 tasks)** — timed editor with word count range, rubric evaluation, and improved sample.
- **Grammar & Sentence Correction (10 MCQs)** — timed MCQs with side-by-side solutions review.

### 2. Cognitive Assessment (`/cognitive`)
- **Motion Challenge** — pure TypeScript Canvas 2D simulation (`requestAnimationFrame` + delta-time, `devicePixelRatio` scaling, seeded `mulberry32` generation, pause on tab blur).
- **Bubble Memory Span** — non-overlapping placement, colorblind-safe Okabe-Ito palette, forward/reverse/position-only modes, optional Web Audio cues.
- **Deductive Reasoning** — syllogisms, ordering, and statement-conclusion puzzles scaled by the adaptive engine.
- **Adaptive Elo Engine (`lib/adaptive.ts`)** — adjusts difficulty from the rolling last 5 rounds and plots skill trajectory.

### 3. AI Literacy & Technical Assessment
- **AI Literacy (`/ai-literacy`)** — 20 balanced MCQs across GenAI fundamentals, prompting, RAG/agents, and responsible AI.
- **Technical Assessment (`/technical`)** — 20 balanced MCQs covering logic, DSA, OOP/DBMS/SQL/REST/Git, and cloud/DevOps/security with syntax-highlighted snippets.

### 4. Coding Rounds (`/coding`)
Full-width, resizable 3-pane workspace (Problem | CodeMirror 6 + Console | Code Generator / Hints) with LeetCode-style testcase tabs (`Case 1`, `Case 2`, `Custom`, `+`), `Ctrl/Cmd+Enter` shortcuts, deadline timers, and `500ms` debounced IndexedDB autosave:
- **Problem Solving (No AI)** — 45 min, 2 seeded problems (`1 Easy + 1 Medium`), optional Practice hints.
- **Debugging Assessment (Round 3)** — 20 min, 1 problem, 5 marks across 6 bug families. Generates fresh multi-line defects via Gemini verified against tests (falls back to verified authored tasks). Exam mode (no AI/hints) or Learn mode (3-level deterministic hint ladder + Socratic Debug Coach).
- **AI-Assisted Coding (Round 4)** — 45 min, 1–2 medium problems, 10 marks (`40` tests + `15×4` rubric), **2,000-token server-authoritative budget**. Prompt-only code generator receives **only** language, required signature, and your prompt (no problem statement leaked), blocks explanations/hints/off-topic chat at zero token cost, preserves exact method signatures, formats output cleanly, and auto-inserts straight into the editor.
- **Analytics & Reference Catalog** — pure raw-event metrics (questions solved, avg time to 1st run, avg time to solve, 1st-submit pass rate, compile error rate, earlier-vs-recent improvement deltas, last-10 score chart) plus a searchable 200+ item CampusMonk reference catalog.

### 5. Operations, Feedback & Admin
- **Feedback & Complaints (`/feedback`)** — categorized form (Feedback / Bug / Complaint / Suggestion) with spam protection feeding the admin inbox.
- **Privacy Notice (`/privacy`)** — explains local storage, masked IP hashing (`/24` IPv4, `/48` IPv6), and retention windows.
- **Private Admin Console (`/admin`, `/admin/login`)** — hidden behind a plain **`404`** when unauthenticated or not in `ADMIN_EMAILS`; uses `httpOnly` `SameSite=Lax` signed cookies, brute-force limiting (`5` tries / `15` min with Redis + in-memory fallback), `no-store`, and `noindex`.
- **Health Endpoints** — `GET /api/health` (liveness) and `GET /api/ready` (dependency readiness).

---

## Local Setup

```bash
npm install
cp .env.example .env.local
```

Configure the essentials in `.env.local` (never commit `.env.local` — it is gitignored):

```env
# AI generation, evaluation, debug injection & Round 4 code generation
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.1-flash-lite
GEMINI_FALLBACK_MODELS=gemini-3.5-flash,gemini-flash-lite-latest,gemini-3.5-flash-lite

# Live Java/C/C++ code execution (OnlineCompiler.io Judge0-compatible or self-hosted Judge0 CE)
# Leave JUDGE0_BASE_URL blank to use the local MockExecutionProvider
JUDGE0_BASE_URL=https://api.onlinecompiler.io/api/judge0
JUDGE0_API_KEY=your_onlinecompiler_api_key

# Optional shared Redis store (falls back to in-memory map in local dev)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

# Security secrets (generate unique values with: openssl rand -hex 32)
IP_HASH_SECRET=
ATTEMPT_TOKEN_SECRET=
ADMIN_SESSION_SECRET=

# Private /admin access (leave ADMIN_EMAILS blank to keep /admin returning 404)
ADMIN_EMAILS=you@example.com
ADMIN_PASSWORD=your_strong_admin_password
```

Run locally:

```bash
npm run dev        # Development server
npm run typecheck  # Strict TypeScript check
npm run test       # Vitest unit test suite
npm run build      # Production build
npm run start      # Serve production build
```

Validate the coding problem JSON bank:

```bash
npx tsx scripts/validate-problems.ts
```

---

## Test Results

All checks below were run directly against the production build of this repository.

### Build, Types & Unit Tests
| Check | Result |
| --- | --- |
| `npm run typecheck` | **Passed** — `0` errors |
| `npm run test` (Vitest) | **Passed** — `15/15` files, `71/71` tests |
| `npm run build` | **Passed** — `45/45` routes compiled cleanly |
| Shared First Load JS | **`103 kB`** (`Middleware`: `34.4 kB`) |

Key route sizes: `/` `4.45 kB` (`124 kB` First Load JS), `/coding` `8.76 kB` (`128 kB`), `/coding/ai-assisted` `6.26 kB` (`145 kB`), `/coding/debugging` `5.27 kB` (`144 kB`), `/coding/problem-solving` `3.44 kB` (`142 kB`), `/admin` `4.45 kB` (`114 kB`, isolated chunk), `/feedback` `4.58 kB` (`118 kB`), `/privacy` `171 B` (`106 kB`).

### k6 Load Test (500 Concurrent Users)
Tested against a local production server (`next start -p 3100`) ramping `0 → 50 → 150 → 300 → 500` VUs over `1m 55.3s` across `/`, `/english`, `/cognitive`, `/coding`, `/history`, `/api/health`, and `/api/problems/next` (no Gemini or Judge0 quota spent).

| Metric | Measured Value | Target |
| --- | --- | --- |
| Peak Virtual Users | **500** | 500 |
| Total Requests | **82,457** (`715.18 req/s`) | — |
| Failed Requests | **0.00%** (`0 / 82,457`) | `< 1%` |
| Checks Passed | **100.00%** (`164,914 / 164,914`) | `100%` |
| Median (`p50`) Latency | **1.24 ms** | — |
| `p90` / `p95` Latency | **3.96 ms / 5.55 ms** | `< 500 ms` |
| Max Latency | **76.8 ms** | — |
| Throughput Received | **32 MB/s** (`3.6 GB` total) | — |

*(Loopback numbers exclude public internet RTT; real Vercel/cloud responses will add network latency.)*

### Live Security, Header & Guardrail Checks
| Check | Result |
| --- | --- |
| `GET /api/health` | `200 OK` |
| Security Headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy: microphone=(self)`, `CSP frame-ancestors 'none'`, `HSTS` |
| Unauth `GET /admin` | `404` + `no-store` + `noindex, nofollow, noarchive` |
| Unauth `GET /api/admin/overview` | `404` + `no-store` + `noindex, nofollow, noarchive` |
| Unauth `PATCH /api/admin/flags` | `404` + `no-store` + `noindex, nofollow, noarchive` |
| `GET /api/problems/next` leak scan | `200 OK` — **zero** hidden tests, `referenceSolution`, `BUGGY_SAMPLE`, or `expectedApproach` leaked |
| `POST /api/assistant` (`"explain this question to me"`) | `422` blocked at **0 tokens / 0 Gemini calls** |
| `POST /api/events` (25-event oversized batch) | `400` rejected |
| `POST /api/events` (valid batch) | `204` accepted |
| `POST /api/admin/login` offline Redis fallback | Caught gap during sandbox test and added in-memory per-IP-hash brute-force fallback (`5` tries / `15` min) |

### Live Integration Checks
- **OnlineCompiler.io (Judge0-compatible):** `200 OK` — `39` languages verified, live Java batch execution passing.
- **Upstash Redis:** `200 PONG` verified.
- **Debugging AI generation:** verified live returning multi-line Java defects failing at least one test case.

---

## Project Structure

```text
app/                App Router pages, layouts, and server-only API routes
assets/             UI screenshots used in this README
components/         Shared UI primitives, app shell, MCQ runner, code blocks
data/problems/      Verified executable coding problems (with hidden tests & harnesses)
docs/RUNBOOK.md     Operational runbook (quota, judge/Redis outages, rotation, rollback)
engine/             Pure TypeScript Canvas 2D & placement engines (React-free)
features/           Domain UI (coding IDE, English, cognitive, admin, feedback)
hooks/              Derived streak, 3-way theme, countdown, mounted hooks
lib/                Gemini client, Redis/IP/HMAC/circuit-breaker infra, coding helpers, analytics
store/              Persisted schema-versioned Zustand stores (v3)
tests/              15 Vitest suites (71 tests)
middleware.ts       Security headers and admin cache/robots protection
```

---

## Deployment (Vercel)

1. Push this repo to GitHub (`.gitignore` already excludes `.env.local`, `node_modules/`, and `.next/`).
2. Import it in Vercel and add the variables from `.env.example` under **Settings → Environment Variables** *(paste Upstash URL/token **without** surrounding quotes, and use a strong unique `ADMIN_PASSWORD` + freshly generated 32-byte secrets)*.
3. GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs `typecheck`, `test`, `build`, and `npm audit --omit=dev --audit-level=high` on every push and PR.

For incident handling, secret rotation, and rollback steps, see [docs/RUNBOOK.md](docs/RUNBOOK.md).
