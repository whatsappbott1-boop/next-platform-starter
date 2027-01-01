import { Inject, Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import { ENV, type Env } from '../config/env.js';

const ISSUER = 'realty-life';
const AUDIENCE = 'realty-life-api';

export interface AccessTokenClaims {
  userId: string;
  sessionId: string;
}

@Injectable()
export class AccessTokenService {
  readonly ttlSeconds: number;
  private readonly key: Uint8Array;

  constructor(@Inject(ENV) env: Env) {
    this.ttlSeconds = env.ACCESS_TOKEN_TTL_SECONDS;
    this.key = new TextEncoder().encode(env.JWT_SECRET);
  }

  sign({ userId, sessionId }: AccessTokenClaims): Promise<string> {
    return new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.ttlSeconds}s`)
      .sign(this.key);
  }

  async verify(token: string): Promise<AccessTokenClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
        requiredClaims: ['sub', 'sid', 'exp'],
      });
      return { userId: payload.sub as string, sessionId: payload['sid'] as string };
    } catch {
      return null;
    }
  }
}
