// Vitest global setup (runs once per test file, before imports of the file under test).
//
// - Loads server/.env so tests see the same configuration as `npm run dev`.
// - Forces NODE_ENV=test and silent logging so request logs do not drown the test output.
// - Probes DATABASE_URL once; DB-backed suites call `describeWithDb` (tests/helpers/db.ts),
//   which skips them with a clear message when the database is unreachable.
import 'dotenv/config';
import { assertTestDatabase } from '../scripts/test-db-guard.cjs';

// Suites mutate data; never connect them to remote or ordinary development databases.
if (process.env.DATABASE_URL) assertTestDatabase(process.env.DATABASE_URL, 'DATABASE_URL');
if (process.env.VERCEL || process.env.NODE_ENV === 'production') throw new Error('Tests cannot run in Vercel or production');
process.env.DATABASE_URL ??= 'postgresql://trustdesk:trustdesk@localhost:5433/trustdesk_test?schema=public';
process.env.DEMO_AGENT_TOKEN ??= 'agent-token-123';
process.env.DEMO_MANAGER_TOKEN ??= 'manager-token-123';
process.env.DEMO_ADMIN_TOKEN ??= 'admin-token-123';

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = process.env.TEST_LOG_LEVEL ?? 'silent';
process.env.AI_PROVIDER = process.env.AI_PROVIDER ?? 'mock';

import { probeDatabase } from './helpers/db.js';

await probeDatabase();
