import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveRepoRoot } from '../src/config/paths.js';

describe('deployment paths', () => {
  it('uses the Vercel project cwd instead of the bundled module location', () => {
    const cwd = path.resolve('var', 'task');
    expect(resolveRepoRoot(true, cwd, 'file:///tmp/bundled/config/paths.js')).toBe(cwd);
  });
});
