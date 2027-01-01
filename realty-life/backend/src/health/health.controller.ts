import { Controller, Get, Inject, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { sql } from 'kysely';
import { ApiError } from '../common/api-error.js';
import { Public } from '../auth/auth.guard.js';
import { DB, type Db } from '../database/database.module.js';
import { RateLimit } from '../rate-limit/rate-limit.guard.js';
import { REDIS } from '../redis/redis.module.js';

@Controller('health')
@RateLimit(null)
@Public()
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Get('live')
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    try {
      await Promise.all([sql`select 1`.execute(this.db), this.redis.ping()]);
    } catch (error) {
      this.logger.error(`Readiness check failed: ${(error as Error).message}`);
      throw new ApiError(503, 'NOT_READY', 'A dependency is unavailable.');
    }
    return { status: 'ok' };
  }
}
