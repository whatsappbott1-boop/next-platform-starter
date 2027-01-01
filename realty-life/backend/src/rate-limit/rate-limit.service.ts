import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ApiError } from '../common/api-error.js';
import { REDIS } from '../redis/redis.module.js';

// INCR and PEXPIRE must be atomic: a crash between them would leave a counter that never resets.
const CONSUME = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return {count, redis.call('PTTL', KEYS[1])}`;

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** Counts one attempt against a fixed window and throws 429 once `limit` is exceeded. */
  async consume(key: string, limit: number, windowSeconds: number): Promise<void> {
    const [count, ttlMs] = await this.run(
      () => this.redis.eval(CONSUME, 1, `rl:${key}`, windowSeconds * 1000) as Promise<[number, number]>,
    );
    if (count > limit) {
      throw new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please wait and try again.', {
        retryAfterSeconds: Math.ceil(ttlMs / 1000),
      });
    }
  }

  async reset(key: string): Promise<void> {
    await this.run(() => this.redis.del(`rl:${key}`));
  }

  /** Fails closed: without Redis there is no brute-force protection, so requests are refused. */
  private async run<T>(command: () => Promise<T>): Promise<T> {
    try {
      return await command();
    } catch (error) {
      this.logger.error(`Redis unavailable: ${(error as Error).message}`);
      throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.');
    }
  }
}
