import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

// Singleton PrismaClient. Cached on globalThis so `tsx watch` reloads do not exhaust the pool.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.LOG_LEVEL === 'debug' || env.LOG_LEVEL === 'trace' ? ['query', 'warn', 'error'] : ['warn', 'error'],
  });

// Vercel reuses modules between invocations; cache in every environment so a warm
// instance never constructs another pool. DATABASE_URL itself must point at a pooler.
globalForPrisma.prisma = prisma;
