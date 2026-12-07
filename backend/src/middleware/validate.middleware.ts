import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { AppError } from '../utils/AppError';

type ValidationTarget = 'body' | 'query' | 'params';

export function validate(schema: ZodSchema, target: ValidationTarget = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      throw new AppError(
        400,
        'Validation failed',
        'VALIDATION_ERROR',
        result.error.flatten().fieldErrors,
      );
    }
    req[target] = result.data;
    next();
  };
}
