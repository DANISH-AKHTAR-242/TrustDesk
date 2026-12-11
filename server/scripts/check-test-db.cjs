require('dotenv').config();
const { assertTestDatabase } = require('./test-db-guard.cjs');
assertTestDatabase(process.env.DATABASE_URL, 'DATABASE_URL');
assertTestDatabase(process.env.DIRECT_URL, 'DIRECT_URL');
const runtime = new URL(process.env.DATABASE_URL);
const direct = new URL(process.env.DIRECT_URL);
if (runtime.host !== direct.host || runtime.pathname !== direct.pathname) throw new Error('DATABASE_URL and DIRECT_URL must identify the same test database');
