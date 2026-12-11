# Vercel deployment

TrustDesk deploys as one Vercel project: `web/dist` is served as static Vite output, `api/index.ts` default-exports the Express app as one Node.js Function, `/api/*` and `/health` rewrite to that function, and other non-asset paths fall back to `index.html`. Local development still uses `server/src/index.ts` and `npm run dev`.

## Prerequisites and database

- Use Node.js 20.19+ or 22.12+ in the respective release lines for local builds. The root `engines` range selects Node.js 22 on Vercel.
- Use a managed PostgreSQL database whose migration/admin connection permits `CREATE EXTENSION pg_trgm`. The existing `20260919174035_add_fts` migration runs `CREATE EXTENSION IF NOT EXISTS pg_trgm`; verify this on the chosen provider before production migration.
- `DATABASE_URL` must be the provider's **pooled runtime URL**. Use a serverless-compatible pooler and its documented Prisma parameters.
- `DIRECT_URL` must be the provider's **direct/non-pooled URL**. Prisma uses it for migrations and administrative commands because `schema.prisma` declares `directUrl`.
- Preview and production must use separate databases (or fully isolated provider branches). Set both URLs separately in Vercel's Preview and Production environment scopes. Never let a preview or test command point at production.

Apply committed migrations from a trusted workstation or CI job, not from a request handler:

```bash
cd server
npm ci
DATABASE_URL="$POOLED_URL" DIRECT_URL="$DIRECT_URL" npm run db:deploy
```

Production must never run `prisma migrate dev`, `npm run db:migrate`, the reset seeder, or `npm run test:ci`. Those are development/test workflows and can alter or clear data.

## Vercel environment variables

Set these in Project Settings. Secrets belong in Vercel, never in a committed `.env` file.

| Variable | Production guidance |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | pooled PostgreSQL runtime URL |
| `DIRECT_URL` | direct PostgreSQL migration URL |
| `JWT_SECRET` | random secret, at least 32 characters; defaults/guessable values are rejected |
| `JWT_TTL_SECONDS` | optional; default `43200` |
| `AI_PROVIDER` | `mock` for a safe demonstration, or `openrouter` for live inference |
| `OPENROUTER_API_KEY` | required only for OpenRouter AI or embeddings |
| `OPENROUTER_BASE_URL`, `OPENROUTER_MODEL`, `OPENROUTER_TIMEOUT_MS` | optional OpenRouter overrides |
| `RETRIEVAL_MODE` | `fts` (baseline) or `hybrid` |
| `EMBEDDING_PROVIDER` | `local` for the safe demo; `openrouter` needs its API key |
| `OPENROUTER_EMBEDDING_MODEL` | optional embedding-model override |
| `ALLOW_DEMO_TOKENS` | omit/`false` in production; set `true` only for an intentional demo |
| `DEMO_AGENT_TOKEN`, `DEMO_MANAGER_TOKEN`, `DEMO_ADMIN_TOKEN` | only when demo tokens are explicitly enabled; use random values |
| `DEMO_USER_PASSWORD` | only used when seeding demo users; choose a non-default value outside local demos |
| `LOG_LEVEL` | normally `info`; authorization, cookie, and set-cookie fields are redacted |
| `AI_PRICE_TABLE_JSON` | optional JSON price override |

The executors remain simulated in every environment. Deployment does not enable real orders, refunds, coupons, payments, carrier actions, or account changes.

## Build and deploy

`vercel.json` runs reproducible `npm ci` installs in the root, `server`, and `web`. The build generates Prisma Client, compiles the server, and publishes the Vite output from `web/dist`. The build also packages the Markdown files in `data/knowledge_base` into a module imported by the function. Evaluation API results live in PostgreSQL. The local `npm run eval` command writes reports.

Once the preview migrations succeed, set a unique `DEMO_USER_PASSWORD` in your local shell and run `npm run db:seed --prefix server` with the preview credentials. Use `admin@trustdesk.local` with that password to verify login and run a mock evaluation in the preview. Keep preview seed credentials separate from production credentials.

```bash
# Local production build
npm ci
npm run build

# Preview from the repository root with an authenticated, linked Vercel CLI
npx vercel pull --environment=preview
npx vercel build
npx vercel deploy

# Production, after preview smoke tests and migration approval
npx vercel --prod
```

The repository does not auto-deploy or provision paid resources. When Git integration is enabled, a branch/PR creates a Preview deployment and the configured production branch creates Production deployments. Keep environment scoping separate as described above.

## Operational limits and security

- The API evaluation is critical work, so the request awaits it; `maxDuration` is 300 seconds to cover the bounded eight-case run. Ordinary failures are persisted immediately. If the platform forcibly terminates the invocation, the next eval create/get/list reconciles a row older than six minutes to `failed`. A larger workload needs a durable queue/Workflow rather than `waitUntil` or a detached Promise.
- Function storage is read-only except temporary `/tmp`; no runtime path treats it as durable storage.
- Login and evaluation-start limits are stored in PostgreSQL, so cold starts and horizontal scaling cannot bypass them.
- `pg_trgm` availability and migration privileges are a provider selection requirement.

## Dependency audit status (2026-12-10)

- `web`: `npm audit` reports 0 vulnerabilities with Vite 8.3.8 and React Router 7.18.7.
- `server`: the audit reports 4 high and 11 moderate findings. The highs involve Prisma 6 CLI configuration dependencies `deepmerge-ts` and `effect`. They appear in `npm audit --omit=dev` because Prisma Client has an optional peer dependency on the CLI. TrustDesk request handlers use the generated client and do not accept Prisma configuration from callers. Run the CLI with trusted configuration until the separate Prisma 7 migration can be tested. [Prisma 6 stopped receiving security updates on November 19, 2026](https://www.prisma.io/docs/orm/release-status).
- The remaining moderate findings are in the ESLint toolchain.

## Database-backed tests

Tests modify data and are restricted to a local database named `trustdesk_test`. Create that separate database in local PostgreSQL, set both `DATABASE_URL` and `DIRECT_URL` to its loopback URL, then run `npm run test:ci --prefix server`. The reset seeder uses the same restriction and refuses Vercel or production. The test command rejects remote URLs before migration. Ordinary tests skip database-backed suites when the local test database is unavailable.
