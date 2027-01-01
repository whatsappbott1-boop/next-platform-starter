import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { DB, type Db } from '../database/database.module.js';
import { AccessTokenService, type AccessTokenClaims } from './access-token.service.js';

const PUBLIC = Symbol('PUBLIC');

/** Opts a route out of authentication. Everything else requires it. */
export const Public = () => SetMetadata(PUBLIC, true);

type AuthenticatedRequest = Request & { auth?: AccessTokenClaims };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokenService,
    @Inject(DB) private readonly db: Db,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1];
    const claims = token ? await this.accessTokens.verify(token) : null;
    if (!claims || !(await this.isSessionActive(claims))) {
      throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    }

    request.auth = claims;
    return true;
  }

  /** Checked on every request so that signing out takes effect before the token expires. */
  private async isSessionActive({ sessionId, userId }: AccessTokenClaims): Promise<boolean> {
    const session = await this.db
      .selectFrom('sessions')
      .select('id')
      .where('id', '=', sessionId)
      .where('user_id', '=', userId)
      .where('revoked_at', 'is', null)
      .executeTakeFirst();
    return session !== undefined;
  }
}

export const CurrentAuth = createParamDecorator(
  (_: unknown, context: ExecutionContext): AccessTokenClaims => {
    const { auth } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!auth) throw new Error('CurrentAuth used on a route without authentication');
    return auth;
  },
);
