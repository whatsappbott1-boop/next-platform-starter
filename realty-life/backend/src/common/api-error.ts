import { HttpException } from '@nestjs/common';

/** An expected failure. `code` is the stable, machine-readable part of the API contract. */
export class ApiError extends HttpException {
  constructor(
    status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message, status);
  }
}
