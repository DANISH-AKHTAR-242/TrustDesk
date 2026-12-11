import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Vercel runs the bundled function with the project root as cwd; local source is three levels deep. */
export function resolveRepoRoot(isVercel: boolean, cwd: string, moduleUrl: string): string {
  return isVercel ? path.resolve(cwd) : path.resolve(path.dirname(fileURLToPath(moduleUrl)), '../../..');
}

export const REPO_ROOT = resolveRepoRoot(Boolean(process.env.VERCEL), process.cwd(), import.meta.url);
export const DATA_DIR = path.join(REPO_ROOT, 'data');
export const KNOWLEDGE_BASE_DIR = path.join(DATA_DIR, 'knowledge_base');
export const REPORTS_DIR = path.join(REPO_ROOT, 'reports');
