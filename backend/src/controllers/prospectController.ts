import type { NextFunction, Request, Response } from 'express';
import { prospectService } from '../services/prospectService.js';
import { ValidationError } from '../utils/errors.js';
import { createProspectSchema } from '../validation/schemas.js';

export async function createProspect(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = createProspectSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid prospect input.', parsed.error.flatten());
    }
    const prospect = await prospectService.createOrUpdateProspect(parsed.data);
    res.status(201).json({ prospect });
  } catch (err) {
    next(err);
  }
}
