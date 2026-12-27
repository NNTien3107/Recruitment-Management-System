import { AsyncLocalStorage } from 'async_hooks';
import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../auth/types/auth-user';

export interface RequestContext {
  req: AuthenticatedRequest;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function requestContextMiddleware(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
) {
  requestContext.run({ req }, () => next());
}
