import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { getDatabaseHealth } from '../config/database.js';
import { AppError, ConfigurationError, ValidationError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function requireDatabase(_req: Request, _res: Response, next: NextFunction): void {
  const health = getDatabaseHealth();
  if (!health.connected) {
    next(
      new ConfigurationError(
        health.error ??
          'MongoDB is not connected. Configure a reachable MONGODB_URI in .env to persist and query research data.',
        { dbState: health.stateLabel }
      )
    );
    return;
  }
  next();
}

export function validateObjectIdParam(paramName = 'id') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const value = req.params[paramName];
    if (!value || !mongoose.Types.ObjectId.isValid(value)) {
      next(new ValidationError(`Invalid ${paramName} identifier format.`));
      return;
    }
    next();
  };
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    logger.warn('Operational request error', {
      code: err.code,
      statusCode: err.statusCode,
      path: req.path,
      message: err.message,
    });
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  const message = err instanceof Error ? err.message : 'Unexpected server error';
  logger.error('Unhandled server error', {
    path: req.path,
    method: req.method,
    error: message,
  });

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.',
    },
  });
}
