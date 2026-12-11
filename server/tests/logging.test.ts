import pino, { type DestinationStream } from 'pino';
import { describe, expect, it } from 'vitest';
import { loggerOptions, REDACTED_LOG_PATHS } from '../src/config/logger.js';

describe('structured logging', () => {
  it('redacts authorization, cookie and set-cookie values', () => {
    let output = '';
    const destination: DestinationStream = {
      write(chunk: string) {
        output += chunk;
      },
    };
    const log = pino(loggerOptions('info'), destination);

    log.info({
      req: {
        headers: {
          authorization: 'Bearer should-never-be-logged',
          cookie: 'session=request-secret',
        },
      },
      res: {
        headers: {
          'set-cookie': 'session=response-secret',
        },
      },
    });

    expect(REDACTED_LOG_PATHS).toHaveLength(3);
    expect(output).not.toContain('should-never-be-logged');
    expect(output).not.toContain('request-secret');
    expect(output).not.toContain('response-secret');

    const record = JSON.parse(output) as {
      req: { headers: { authorization: string; cookie: string } };
      res: { headers: { 'set-cookie': string } };
    };
    expect(record.req.headers.authorization).toBe('[REDACTED]');
    expect(record.req.headers.cookie).toBe('[REDACTED]');
    expect(record.res.headers['set-cookie']).toBe('[REDACTED]');
  });
});
