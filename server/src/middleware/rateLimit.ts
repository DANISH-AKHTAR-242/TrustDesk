import { createHash } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { AppError } from '../errors/AppError.js';

interface RateLimitOptions {
  scope: string;
  limit: number;
  windowMs: number;
  subject?: (req: Request) => string;
}

function requestIp(req: Request): string {
  const forwarded = req.header('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || req.ip || req.socket.remoteAddress || 'unknown';
}

/**
 * PostgreSQL-backed fixed-window limiter. Unlike an in-memory map, this applies
 * consistently across cold starts and concurrent Vercel function instances.
 */
export function rateLimit(options: RateLimitOptions): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const now = Date.now();
      const windowStart = new Date(Math.floor(now / options.windowMs) * options.windowMs);
      const subject = options.subject?.(req) ?? requestIp(req);
      const subjectHash = createHash('sha256').update(subject).digest('hex');
      const row = await prisma.apiRateLimit.upsert({
        where: {
          scope_subjectHash_windowStart: {
            scope: options.scope,
            subjectHash,
            windowStart,
          },
        },
        create: { scope: options.scope, subjectHash, windowStart, count: 1 },
        update: { count: { increment: 1 } },
        select: { count: true },
      });
      // Bound storage across warm/cold instances; cleanup is awaited, never detached.
      await prisma.apiRateLimit.deleteMany({
        where: { windowStart: { lt: new Date(now - 24 * 60 * 60 * 1000) } },
      });

      const retryAfterSeconds = Math.max(1, Math.ceil((windowStart.getTime() + options.windowMs - now) / 1000));
      res.setHeader('RateLimit-Limit', String(options.limit));
      res.setHeader('RateLimit-Remaining', String(Math.max(0, options.limit - row.count)));
      res.setHeader('RateLimit-Reset', String(retryAfterSeconds));
      if (row.count > options.limit) {
        res.setHeader('Retry-After', String(retryAfterSeconds));
        next(new AppError('RATE_LIMITED', 429, 'Too many requests; retry after the current rate-limit window', { retry_after_seconds: retryAfterSeconds }));
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

// Unit/integration suites intentionally exercise login many times in one process.
// Production and development keep the real limits; tests use a high ceiling.
const testLimit = env.NODE_ENV === 'test' ? 10_000 : undefined;

export const loginRateLimit = rateLimit({ scope: 'auth-login', limit: testLimit ?? 10, windowMs: 60_000 });
export const evalRateLimit = rateLimit({
  scope: 'eval-run',
  limit: testLimit ?? 3,
  windowMs: 60_000,
  subject: (req) => req.principal?.userId ?? requestIp(req),
});
