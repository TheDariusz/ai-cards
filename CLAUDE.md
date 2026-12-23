# AI Cards

English flashcard PWA for Polish speakers (originally single-user; owner is user id 1). React Router 8 (framework mode) on
Cloudflare Workers · D1 + Drizzle · R2 audio · OpenRouter for LLM + TTS. Product/setup: README.md.

## Commands

- `npm run dev` — http://localhost:5173 (local D1/R2 via Miniflare)
- `npm test` — Vitest; single file: `npx vitest run tests/<name>.test.ts`
- `npm run typecheck` — `wrangler types && react-router typegen && tsc -b`; **requires `.dev.vars` with every key from `.dev.vars.example`** (values can be empty) or `Env` won't resolve — after pulling, add any new keys
- `npx drizzle-kit generate` then `npx wrangler d1 migrations apply DB --local`
- Prod logs: Grafana Cloud Loki, `{service="ai-cards"}` (plus `env=prod`, `level`; structured lines from `context.log`), queried through the read-only `grafana` MCP server in `.mcp.json` (cookbook: `../thedariusz-ops/docs/querying-logs.md`)
  `npx wrangler tail ai-cards` is the raw fallback where every `console.*` line, including LLM/TTS, login-mail and reminder failures, shows up
- Never run `npm run deploy` — deploy is CI-only, and every push to `master` deploys once tests pass

## Architecture

- Ports & adapters: `app/lib/ai.ts` is the port (`AiProvider`), `app/lib/openrouter.ts` the only adapter. `pipeline`/`repo` take a `deps` object — that's what makes them testable; keep it.
- Mail follows the same pattern: `app/lib/mailer.ts` is the port, `app/lib/resend.ts` the only adapter. Logs too: `app/lib/logger.ts` is the port (buffering `Logger`, `context.log` on every request), `app/lib/loki.ts` the only adapter; blank Loki config means a null sink, and a push failure never fails a request. `workers/app.ts` has two intentional edits to the template: the daily reminder cron (`scheduled`) and the per-request logger flushed with `ctx.waitUntil`.
- `app/db/repo.ts` is the only file that touches Drizzle. Routes call repo functions, never build queries.
- Generation is fire-and-forget: `context.cloudflare.ctx.waitUntil(runCardPipeline(...))`. Cards go `pending → ready | failed`; home polls every 3s while pending.
- A day is complete once it has a `day_log` row: `applyReview` writes it when nothing is due or after 10 reviews, and `completeFirstLearning` writes it when nothing is due at that moment, so a first learning can complete the day (with cards still due, only the reviews do).
- Practice (`/practice`, `app/lib/practice.ts`) is read-only: it never calls `applyReview`, because `schedule` stretches the interval on every review regardless of elapsed time.
- Screens: the `shell` layout (bottom tabs on phones, sidebar from 900px) wraps Today (`/`), `/cards` and `/settings` (theme, language, reminder, credits, export, the owner's link to `/admin`). `/streak` (month calendar), `/learn`, `/review`, `/practice` and `/cards/:id` are focused screens outside it with a back or close link in a `.task-head` header.
- Auth is a magic link (`app/lib/login.ts`): open sign-up capped by `MAX_SIGNUPS_PER_DAY`, owner blocks users on `/admin` (`users.blocked_at`, enforced in `requireAuth`); the session cookie holds `userId`.
- Credits (`app/lib/credits.ts`): every OpenRouter call goes through `aiFromEnv(env, usageRecorder(db, userId))` after a `hasCredits(db, userId)` check. Cost is micro-dollars in `usage_log`; balance = `credit_grants` − `usage_log`, computed on read. The owner is never limited.
- Every loader/action starts with `const userId = await requireAuth(request, env)` (public exceptions: `login`, `login/verify`, `logout`, the `home` loader's guest branch and the `shell` layout loader — no session at all renders the landing page without the shell, any cookie still goes through `requireAuth`; `admin` wraps it in `requireOwner`), and every repo call that reads or writes user data takes that `userId` (2nd arg). A card id owned by another user behaves as missing — never add a repo function that looks a card up by id alone (`markReady`/`markFailed` are pipeline-internal exceptions).
- UI language (Polish default, English): the `locale` cookie drives the UI (root loader → `<html lang>`), set by the public `POST /locale`; `users.locale` is saved alongside it only so mail (login link, reminder) goes out in the user's language. Components read strings with `const t = useT()` (`app/lib/i18n.ts`); non-React code uses `dict[locale]`. Every new string goes into both `pl` and `en` — a key missing from `en` fails typecheck.
- `context.cloudflare.{env,ctx}` comes from `workers/context.d.ts`, which must augment **two** module paths (see comment there). Keep `react-router` and `@react-router/dev` pinned to exact `8.0.0`.

## Conventions

- `app/` code: no semicolons, single quotes, 2-space. Untouched CF-template files (`root.tsx`, `entry.server.tsx`, `workers/app.ts`, `vite.config.ts`) keep template style — leave them.
- **No Tailwind utilities.** The plugin is template leftover; styling is hand-written semantic classes in `app/app.css`.
- No linter/formatter — match surrounding code.
- Conventional commits (`feat:`, `fix:`, `docs:`, `ci:`).
- Small scale (open sign-up, but capped per day and by credits) is a deliberate constraint: per-user O(n) scans are intentional (see `countReviewsOn`).
- Timestamps are epoch ms; day keys are `YYYY-MM-DD` in Europe/Warsaw (`app/lib/streak.ts`).

## Linear workflow (via Linear MCP)
This repo maps to the **"AI Cards"** project in my Linear workspace.
The Linear MCP server is connected; use it to read and update issue state —
don't ask me to paste issue details.
 
### Start of session
- Show my open issues for this project assigned to me (Dariusz) with status
  **In Progress** or **In Review** — this is my "Resume Work" filter.
  Summarize where I left off and the concrete next step for each.
- If nothing is in progress, take the highest-priority issue with status
  **Ready** (my "Next" filter) and propose starting it.
### While working
- When you start an issue, move it to **In Progress**.
- Each Linear issue carries a `branchName` — check out that branch before you
  start (I use git worktrees).
- Apply labels consistently: `backend`, `frontend`, `infrastructure`,
  `Bug`, `Feature`, `Improvement`, `Documentation`, `Maintenance`, `Research`.
### End of session
- Add a short comment to the issue: what's done, the next concrete step,
  anything blocked. This is my handoff for tomorrow.
- Move the issue to **In Review** when it's ready for review.

## Testing

- Node 24 (`.node-version`) — Node 26 breaks better-sqlite3's native binding and tests won't run.
- Pure logic + adapters with stubs (`vi.stubGlobal('fetch', …)` in `tests/openrouter.test.ts` and `tests/resend.test.ts`, fake deps in `tests/pipeline.test.ts`, `tests/login.test.ts`, `tests/reminder-job.test.ts`).
- DB tests use `tests/helpers/db.ts`: in-memory better-sqlite3 replaying the real `drizzle/*.sql`.
- **No UI test infra** (no jsdom/testing-library) and don't add it — route/keyboard behavior is verified manually.

Specs and plans live in `docs/superpowers/`.
