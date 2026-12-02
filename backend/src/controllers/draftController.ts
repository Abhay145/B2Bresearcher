import type { NextFunction, Request, Response } from 'express';
import { historyPersistenceService } from '../services/historyPersistenceService.js';
import { ValidationError } from '../utils/errors.js';
import { updateDraftSchema } from '../validation/schemas.js';

export async function updateDraft(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = updateDraftSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid draft update payload.', parsed.error.flatten());
    }
    const draft = await historyPersistenceService.updateDraft(req.params.id, parsed.data);
    res.json({ draft });
  } catch (err) {
    next(err);
  }
}

export async function deleteDraft(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await historyPersistenceService.deleteDraft(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
