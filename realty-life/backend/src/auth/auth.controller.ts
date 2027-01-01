import { Body, Controller, HttpCode, Ip, Post } from '@nestjs/common';
import { ZodPipe } from '../common/zod.pipe.js';
import { RateLimit } from '../rate-limit/rate-limit.guard.js';
import type { AccessTokenClaims } from './access-token.service.js';
import { CurrentAuth, Public } from './auth.guard.js';
import {
  loginSchema,
  refreshSchema,
  registerSchema,
  type LoginInput,
  type RefreshInput,
  type RegisterInput,
} from './auth.schemas.js';
import { AuthService, type AuthTokens } from './auth.service.js';

@Controller('v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @RateLimit({ name: 'register', limit: (env) => env.RATE_LIMIT_REGISTER_PER_HOUR, windowSeconds: 3600 })
  @Post('register')
  register(@Body(new ZodPipe(registerSchema)) body: RegisterInput, @Ip() ip: string): Promise<AuthTokens> {
    return this.auth.register(body, ip);
  }

  @Public()
  @RateLimit({ name: 'login', limit: (env) => env.RATE_LIMIT_LOGIN_PER_MINUTE, windowSeconds: 60 })
  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodPipe(loginSchema)) body: LoginInput, @Ip() ip: string): Promise<AuthTokens> {
    return this.auth.login(body, ip);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body(new ZodPipe(refreshSchema)) body: RefreshInput, @Ip() ip: string): Promise<AuthTokens> {
    return this.auth.refresh(body.refreshToken, ip);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@CurrentAuth() auth: AccessTokenClaims, @Ip() ip: string): Promise<void> {
    return this.auth.logout(auth, ip);
  }
}
