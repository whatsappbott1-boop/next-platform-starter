import { CanActivate, ExecutionContext, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ENV, type Env } from '../config/env.js';
import { rateLimitIpKey } from './client-ip.js';
import { RateLimitService } from './rate-limit.service.js';

interface Policy {
  name: string;
  limit: (env: Env) => number;
  windowSeconds: number;
}

const POLICY = Symbol('RATE_LIMIT_POLICY');
const DEFAULT_POLICY: Policy = {
  name: 'default',
  limit: (env) => env.RATE_LIMIT_DEFAULT_PER_MINUTE,
  windowSeconds: 60,
};

/** Replaces the default per-IP policy on a route. `null` exempts it. */
export const RateLimit = (policy: Policy | null) => SetMetadata(POLICY, policy);

/** Applied globally, so a new endpoint is rate limited unless it opts out. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimit: RateLimitService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const override = this.reflector.getAllAndOverride<Policy | null | undefined>(POLICY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (override === null) return true;

    const policy = override ?? DEFAULT_POLICY;
    const request = context.switchToHttp().getRequest<Request>();
    const key = `${policy.name}:${rateLimitIpKey(request.ip ?? 'unknown')}`;
    await this.rateLimit.consume(key, policy.limit(this.env), policy.windowSeconds);
    return true;
  }
}
