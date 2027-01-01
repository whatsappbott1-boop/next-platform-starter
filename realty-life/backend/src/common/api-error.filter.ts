import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { ApiError } from './api-error.js';

const CODES_BY_STATUS: Record<number, string> = {
  400: 'BAD_REQUEST',
  404: 'NOT_FOUND',
  413: 'PAYLOAD_TOO_LARGE',
};

/** Gives every error response the same body: `{ error: { code, message, details? } }`. */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof ApiError) {
      const { code, message, details } = exception;
      response.status(exception.getStatus()).json({ error: { code, message, details } });
      return;
    }

    // Framework errors: unknown route, malformed JSON, body too large.
    const status = httpStatusOf(exception);
    if (status < 500) {
      const code = CODES_BY_STATUS[status] ?? 'REQUEST_FAILED';
      response.status(status).json({ error: { code, message: 'The request could not be processed.' } });
      return;
    }

    this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : exception);
    response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }
}

function httpStatusOf(exception: unknown): number {
  if (exception instanceof HttpException) return exception.getStatus();
  // body-parser errors are plain Errors carrying a status.
  const status = (exception as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 ? status : 500;
}
