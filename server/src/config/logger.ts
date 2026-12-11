import pino, { type LoggerOptions } from 'pino';
import { env } from './env.js';

/**
 * Secrets that can appear in pino-http's serialized request/response objects.
 * Keep this list at the logger boundary so every log call, including automatic
 * request-completion logs, receives the same protection.
 */
export const REDACTED_LOG_PATHS = Object.freeze([
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
]);

export function loggerOptions(level: string = env.LOG_LEVEL): LoggerOptions {
  return {
    level,
    redact: {
      paths: [...REDACTED_LOG_PATHS],
      censor: '[REDACTED]',
    },
  };
}

export const logger = pino(loggerOptions());
