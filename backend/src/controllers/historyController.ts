import type { NextFunction, Request, Response } from 'express';
import { historyPersistenceService } from '../services/historyPersistenceService.js';

export async function getDashboard(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const summary = await historyPersistenceService.getDashboardSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

export async function listHistory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const items = await historyPersistenceService.listHistory({ status, search });
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function getHistoryItem(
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
