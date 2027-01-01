import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { recordAudit } from '../audit/audit.js';
import { ApiError } from '../common/api-error.js';
import { ENV, type Env } from '../config/env.js';
import { DB, isUniqueViolation, type Db } from '../database/database.module.js';
import { createProfile } from '../profile/create-profile.js';
import { CharacterCatalog } from '../profile/character-catalog.js';
import { rateLimitIpKey } from '../rate-limit/client-ip.js';
import { RateLimitService } from '../rate-limit/rate-limit.service.js';
import { AccessTokenService, type AccessTokenClaims } from './access-token.service.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { newRefreshSecret, parseRefreshToken } from './refresh-token.js';

const LOGIN_ATTEMPT_WINDOW_SECONDS = 15 * 60;

export interface AuthTokens {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly accessTokens: AccessTokenService,
    private readonly rateLimit: RateLimitService,
    private readonly catalog: CharacterCatalog,
  ) {}

  async register(input: RegisterInput, ip: string | null): Promise<AuthTokens> {
    const passwordHash = await hashPassword(input.password);
    try {
      return await this.db.transaction().execute(async (tx) => {
        const user = await tx
          .insertInto('users')
          .values({ email: input.email, password_hash: passwordHash })
          .returning('id')
          .executeTakeFirstOrThrow();
        await createProfile(tx, user.id, input.displayName, this.catalog.defaults);
        await recordAudit(tx, { action: 'account.registered', actorUserId: user.id, ip });
        return this.startSession(tx, user.id, ip);
      });
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_key')) {
        throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
      }
      if (isUniqueViolation(error, 'player_profiles_display_name_key')) {
        throw new ApiError(409, 'DISPLAY_NAME_TAKEN', 'This display name is taken.');
      }
      throw error;
    }
  }

  async login({ email, password }: LoginInput, ip: string | null): Promise<AuthTokens> {
    // Attempts are counted before the password is checked, so parallel guesses cannot slip past the
    // limit. The tight limit includes the address: limiting on email alone would let a rival lock a
    // player out at will. The loose one still bounds guessing from many addresses.
    const account = createHash('sha256').update(email).digest('hex');
    const accountAndIpKey = `login:${account}:${rateLimitIpKey(ip ?? 'unknown')}`;
    await this.rateLimit.consume(
      accountAndIpKey,
      this.env.RATE_LIMIT_LOGIN_PER_ACCOUNT_AND_IP,
      LOGIN_ATTEMPT_WINDOW_SECONDS,
    );
    await this.rateLimit.consume(
      `login:${account}`,
      this.env.RATE_LIMIT_LOGIN_PER_ACCOUNT,
      LOGIN_ATTEMPT_WINDOW_SECONDS,
    );

    const user = await this.db
      .selectFrom('users')
      .select(['id', 'password_hash'])
      .where('email', '=', email)
      .executeTakeFirst();
    const passwordMatches = await verifyPassword(user?.password_hash, password);
    if (!user || !passwordMatches) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
    }

    await this.rateLimit.reset(accountAndIpKey);
    return this.db.transaction().execute((tx) => this.startSession(tx, user.id, ip));
  }

  /**
   * Exchanges a refresh token for a new pair.
   *
   * The token issued just before the current one is still accepted: on mobile networks the response
   * carrying the new token is sometimes lost, and the client can only retry with the old one. Doing so
   * replaces the unused token, so if both are in different hands, whichever is presented later matches
   * neither hash and the session is revoked.
   */
  async refresh(refreshToken: string, ip: string | null): Promise<AuthTokens> {
    const invalid = new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Your session has ended. Sign in again.');
    const presented = parseRefreshToken(refreshToken);
    if (!presented) throw invalid;

    const tokens = await this.db.transaction().execute(async (tx) => {
      const session = await tx
        .selectFrom('sessions')
        .selectAll()
        .where('id', '=', presented.sessionId)
        .forUpdate()
        .executeTakeFirst();
      if (!session || session.revoked_at || session.expires_at <= new Date()) return null;

      const isCurrent = presented.secretHash.equals(session.current_token_hash);
      const isPrevious =
        session.previous_token_hash !== null && presented.secretHash.equals(session.previous_token_hash);
      if (!isCurrent && !isPrevious) {
        await tx
          .updateTable('sessions')
          .set({ revoked_at: new Date(), revoked_reason: 'token_reuse' })
          .where('id', '=', session.id)
          .execute();
        await recordAudit(tx, {
          action: 'session.token_reuse_detected',
          actorUserId: session.user_id,
          ip,
          details: { sessionId: session.id },
        });
        // Returned, not thrown: throwing would roll the revocation back.
        return null;
      }

      const next = newRefreshSecret();
      await tx
        .updateTable('sessions')
        .set({
          current_token_hash: next.secretHash,
          previous_token_hash: presented.secretHash,
          last_used_at: new Date(),
          expires_at: this.sessionExpiry(),
        })
        .where('id', '=', session.id)
        .execute();
      return this.issueTokens({ userId: session.user_id, sessionId: session.id }, next.secret);
    });

    if (!tokens) throw invalid;
    return tokens;
  }

  async logout({ sessionId, userId }: AccessTokenClaims, ip: string | null): Promise<void> {
    await this.db.transaction().execute(async (tx) => {
      const { numUpdatedRows } = await tx
        .updateTable('sessions')
        .set({ revoked_at: new Date(), revoked_reason: 'logout' })
        .where('id', '=', sessionId)
        .where('revoked_at', 'is', null)
        .executeTakeFirstOrThrow();
      if (numUpdatedRows > 0n) {
        await recordAudit(tx, { action: 'session.ended', actorUserId: userId, ip, details: { sessionId } });
      }
    });
  }

  private async startSession(tx: Db, userId: string, ip: string | null): Promise<AuthTokens> {
    const { secret, secretHash } = newRefreshSecret();
    const session = await tx
      .insertInto('sessions')
      .values({ user_id: userId, current_token_hash: secretHash, expires_at: this.sessionExpiry() })
      .returning('id')
      .executeTakeFirstOrThrow();
    await recordAudit(tx, {
      action: 'session.started',
      actorUserId: userId,
      ip,
      details: { sessionId: session.id },
    });
    return this.issueTokens({ userId, sessionId: session.id }, secret);
  }

  private async issueTokens(claims: AccessTokenClaims, refreshSecret: string): Promise<AuthTokens> {
    return {
      accessToken: await this.accessTokens.sign(claims),
      accessTokenExpiresIn: this.accessTokens.ttlSeconds,
      refreshToken: `${claims.sessionId}.${refreshSecret}`,
    };
  }

  private sessionExpiry(): Date {
    return new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  }
}
