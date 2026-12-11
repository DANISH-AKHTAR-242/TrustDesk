import { newId } from '../../db/ids.js';
import { prisma } from '../../db/prisma.js';
import { notFoundError } from '../../errors/AppError.js';
import type { Principal } from '../../middleware/auth.js';
import { mapEvalRun, mapEvalRunSummary, type EvalRunDto, type EvalRunSummaryDto } from './mappers.js';
import { createRunRow, loadEvalCases, markRunFailed, runEvals } from './runner.js';
import type { StartEvalRunBody } from './schemas.js';

/**
 * POST /api/eval-runs validates and creates the row, then awaits the bounded work.
 * This is intentionally synchronous at the function lifecycle level: the evaluation is
 * critical work, and returning before it settles is not reliable on serverless runtimes.
 * runEvals always persists either completed or failed before this Promise settles.
 */
export async function startEvalRun(body: StartEvalRunBody, principal: Principal): Promise<{ eval_run_id: string; status: 'completed' }> {
  await reconcileStaleEvalRuns();
  const provider = body.provider ?? 'mock';
  const cases = await loadEvalCases(body.case_ids);
  const caseIds = cases.map((c) => c.caseId);
  const evalRunId = newId('evalRun');
  await createRunRow(evalRunId, new Date(), provider, caseIds);

  await runEvals({ caseIds, provider, persist: true, writeReportFiles: false, evalRunId, principal });
  return { eval_run_id: evalRunId, status: 'completed' };
}

export async function getEvalRun(evalRunId: string): Promise<EvalRunDto> {
  await reconcileStaleEvalRuns(evalRunId);
  const row = await prisma.evalRun.findUnique({ where: { evalRunId } });
  if (!row) throw notFoundError(`Eval run ${evalRunId} not found`);
  return mapEvalRun(row);
}

export async function listEvalRuns(limit: number): Promise<{ items: EvalRunSummaryDto[]; total: number }> {
  await reconcileStaleEvalRuns();
  const [rows, total] = await Promise.all([
    prisma.evalRun.findMany({ orderBy: { startedAt: 'desc' }, take: limit }),
    prisma.evalRun.count(),
  ]);
  return { items: rows.map(mapEvalRunSummary), total };
}

// A platform timeout cannot run the runner's catch block. On the next eval API
// operation, reconcile abandoned rows older than maxDuration plus one minute.
export const EVAL_RUN_STALE_AFTER_MS = 6 * 60 * 1000;

export async function reconcileStaleEvalRuns(evalRunId?: string): Promise<void> {
  const rows = await prisma.evalRun.findMany({
    where: {
      ...(evalRunId ? { evalRunId } : {}),
      completedAt: null,
      startedAt: { lt: new Date(Date.now() - EVAL_RUN_STALE_AFTER_MS) },
    },
    select: { evalRunId: true },
  });
  await Promise.all(
    rows.map(({ evalRunId: staleId }) =>
      markRunFailed(staleId, new Error('Evaluation exceeded the function execution window or its worker terminated')),
    ),
  );
}
