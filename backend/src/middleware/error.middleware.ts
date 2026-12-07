import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { sendError } from '../utils/apiResponse';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.message, err.code, err.details);
  }

  if (err instanceof mongoose.Error.CastError) {
    return sendError(res, 400, `Invalid ${err.path}: ${err.value}`, 'INVALID_ID');
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return sendError(res, 400, 'Database validation failed', 'VALIDATION_ERROR', err.errors);
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: number }).code === 11000
  ) {
    const keyValue = (err as { keyValue?: Record<string, unknown> }).keyValue;
    return sendError(res, 409, 'Duplicate value violates unique constraint', 'DUPLICATE_KEY', keyValue);
  }

  const message =
    env.NODE_ENV === 'production'
      ? 'An unexpected error occurred'
      : err instanceof Error
        ? err.message
        : 'Unknown error';

  if (env.NODE_ENV !== 'test') {
    console.error('[Error]', err);
  }

  return sendError(res, 500, message, 'INTERNAL_ERROR');
}
