import 'dotenv/config';
import { z } from 'zod';

export const DEFAULT_JWT_SECRET = 'trustdesk-dev-jwt-secret-change-me';

// Every variable listed in server/.env.example. Keep the two in sync.
const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  /** Direct, non-pooled database URL used by Prisma migration/admin commands. */
  DIRECT_URL: z.string().min(1).optional(),
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  AI_PROVIDER: z.enum(['mock', 'openrouter']).default('mock'),
  OPENROUTER_API_KEY: z.string().default(''),
  OPENROUTER_BASE_URL: z.string().url().default('https://openrouter.ai/api/v1'),
  OPENROUTER_MODEL: z.string().default('google/gemini-2.0-flash-001'),
  OPENROUTER_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  /** Optional JSON object { "<model>": { "input_per_million": n, "output_per_million": n } } merged over src/ai/pricing.ts. */
  AI_PRICE_TABLE_JSON: z.string().optional(),
  /** Phase 11 item 3: fts (default, the eval baseline) or hybrid (FTS + embedding cosine fused with RRF). */
  RETRIEVAL_MODE: z.enum(['fts', 'hybrid']).default('fts'),
  /** Which embedding computes knowledge_chunk.embedding: local hashing (default, no network) or OpenRouter. */
  EMBEDDING_PROVIDER: z.enum(['local', 'openrouter']).default('local'),
  OPENROUTER_EMBEDDING_MODEL: z.string().default('openai/text-embedding-3-small'),
  /** Phase 11 item 4: JWT login. The default is for local demos only; set a real secret in production. */
  JWT_SECRET: z.string().min(16).default(DEFAULT_JWT_SECRET),
  JWT_TTL_SECONDS: z.coerce.number().int().positive().default(12 * 60 * 60),
  /** Password given to the three seeded demo users (agent/manager/admin@trustdesk.local). */
  DEMO_USER_PASSWORD: z.string().min(4).default('trustdesk-demo'),
  DEMO_AGENT_TOKEN: z.string().default(''),
  DEMO_MANAGER_TOKEN: z.string().default(''),
  DEMO_ADMIN_TOKEN: z.string().default(''),
  ALLOW_DEMO_TOKENS: z
    .enum(['true', 'false'])
    .default(process.env.NODE_ENV === 'production' ? 'false' : 'true')
    .transform((value) => value === 'true'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type Env = Readonly<z.infer<typeof envSchema>>;

// Cross-field checks that Zod's per-field rules cannot express (fail fast, D-005).
const envSchemaChecked = envSchema.superRefine((e, ctx) => {
  if (e.AI_PRICE_TABLE_JSON) {
    try {
      validatePriceTableJson(e.AI_PRICE_TABLE_JSON);
    } catch (err) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['AI_PRICE_TABLE_JSON'], message: err instanceof Error ? err.message : String(err) });
    }
  }
  if (e.NODE_ENV === 'production' && (e.JWT_SECRET.length < 32 || isWeakJwtSecret(e.JWT_SECRET))) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['JWT_SECRET'],
      message: 'production requires a random JWT secret of at least 32 characters; defaults and guessable secrets are rejected',
    });
  }
  if (e.NODE_ENV === 'production' && !e.DIRECT_URL) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['DIRECT_URL'], message: 'a direct database URL is required in production for migrations and administrative commands' });
  }
  if (e.ALLOW_DEMO_TOKENS && !e.DEMO_AGENT_TOKEN && !e.DEMO_MANAGER_TOKEN && !e.DEMO_ADMIN_TOKEN) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ALLOW_DEMO_TOKENS'], message: 'at least one DEMO_*_TOKEN must be configured when demo tokens are enabled' });
  }
});

function isWeakJwtSecret(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return (
    normalized === DEFAULT_JWT_SECRET ||
    /^(.)\1+$/.test(normalized) ||
    ['secret', 'password', 'jwt-secret', 'changeme', 'change-me', 'trustdesk-secret'].some((weak) => normalized.includes(weak))
  );
}

/** Parses the price-table override the way src/ai/pricing.ts does; throws a readable message on bad input. */
export function validatePriceTableJson(raw: string): void {
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('must be a JSON object keyed by model name');
  for (const [model, price] of Object.entries(parsed as Record<string, unknown>)) {
    const p = price as { input_per_million?: unknown; output_per_million?: unknown } | null;
    if (!p || typeof p.input_per_million !== 'number' || typeof p.output_per_million !== 'number' || p.input_per_million < 0 || p.output_per_million < 0) {
      throw new Error(`"${model}" needs non-negative numeric input_per_million and output_per_million`);
    }
  }
}

function loadEnv(): Env {
  const parsed = envSchemaChecked.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((issue) => {
      const name = issue.path.join('.');
      const reason =
        issue.code === 'invalid_type' && /received undefined/i.test(issue.message) ? 'missing' : issue.message;
      return `  - ${name}: ${reason}`;
    });
    throw new Error(
      `Invalid environment configuration. Fix these variables (see server/.env.example):\n${lines.join('\n')}`,
    );
  }
  return Object.freeze(parsed.data);
}

export const env: Env = loadEnv();
