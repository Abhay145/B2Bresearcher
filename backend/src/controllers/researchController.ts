import type { NextFunction, Request, Response } from 'express';
import { historyPersistenceService } from '../services/historyPersistenceService.js';
import { workflowOrchestrationService } from '../services/workflowOrchestrationService.js';
import { ValidationError } from '../utils/errors.js';
import { generateEmailSchema, startResearchSchema } from '../validation/schemas.js';

export async function startResearch(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = startResearchSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid research request.', parsed.error.flatten());
    }
    const { researchRun, prospect } = await workflowOrchestrationService.startResearchWorkflow(
      parsed.data
    );
    res.status(202).json({
      researchRunId: researchRun._id.toString(),
      status: researchRun.status,
      stages: researchRun.stages,
      prospect,
    });
  } catch (err) {
    next(err);
  }
}

export async function getResearchRun(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const details = await historyPersistenceService.getRunDetails(req.params.id);
    res.json(details);
  } catch (err) {
    next(err);
  }
}

export async function getResearchResults(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const details = await historyPersistenceService.getRunDetails(req.params.id);
    res.json(details);
  } catch (err) {
    next(err);
  }
}

export async function getResearchStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const runId = req.params.id;
    const wantsStream =
      req.query.stream === 'true' ||
      req.path.endsWith('/stream') ||
      req.headers.accept?.includes('text/event-stream');

    const snapshot = await historyPersistenceService.getRunStatus(runId);

    if (!wantsStream) {
      res.json(snapshot);
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: unknown) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    sendEvent({
      type: 'snapshot',
      researchRunId: runId,
      status: snapshot.status,
      stages: snapshot.stages,
      error:
        snapshot.error ??
        snapshot.outreachGuardrail?.message ??
        snapshot.insufficientDataReason,
      timestamp: new Date().toISOString(),
    });

    const isTerminal = ['completed', 'partial', 'insufficient_data', 'failed'].includes(
      snapshot.status
    );
    if (isTerminal) {
      res.end();
      return;
    }

    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 15000);

    const unsubscribe = workflowOrchestrationService.subscribe(runId, (event) => {
      sendEvent(event);
      if (event.type === 'run_completed' || event.type === 'run_failed') {
        clearInterval(heartbeat);
        unsubscribe();
        res.end();
      }
    });

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  } catch (err) {
    next(err);
  }
}

export async function generateEmailForRun(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = generateEmailSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new ValidationError('Invalid email generation request.', parsed.error.flatten());
    }
    const draft = await workflowOrchestrationService.regenerateEmailForRun(
      req.params.id,
      parsed.data
    );
    res.status(201).json({ draft });
  } catch (err) {
    next(err);
  }
}
