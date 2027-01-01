import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { AuthTokens } from '../src/auth/auth.service.js';
import { ENV, loadEnv } from '../src/config/env.js';
import { configureApp } from '../src/configure-app.js';
import { DB, type Db } from '../src/database/database.module.js';
import { REDIS } from '../src/redis/redis.module.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './services.js';

export const TEST_JWT_SECRET = 'test-only-secret-test-only-secret-test';
export const PASSWORD = 'correct horse battery';

export class TestApp {
  private constructor(
    private readonly app: NestExpressApplication,
    readonly db: Db,
  ) {}

  /** Boots the whole application against real Postgres and Redis. */
  static async start(env: Record<string, string> = {}, options: { redis?: Redis } = {}): Promise<TestApp> {
    const builder = Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(
        loadEnv({
          DATABASE_URL: TEST_DATABASE_URL,
          REDIS_URL: TEST_REDIS_URL,
          JWT_SECRET: TEST_JWT_SECRET,
          // Every test shares one address; limits are only tightened by the tests about them.
          RATE_LIMIT_DEFAULT_PER_MINUTE: '100000',
          RATE_LIMIT_REGISTER_PER_HOUR: '100000',
          RATE_LIMIT_LOGIN_PER_MINUTE: '100000',
          ...env,
        }),
      );
    if (options.redis) builder.overrideProvider(REDIS).useValue(options.redis);
    const module = await builder.compile();
    const app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      logger: false,
    });
    configureApp(app);
    await app.init();
    return new TestApp(app, app.get<Db>(DB));
  }

  stop(): Promise<void> {
    return this.app.close();
  }

  get http() {
    return request(this.app.getHttpServer());
  }

  register(overrides: Record<string, unknown> = {}) {
    return this.http.post('/v1/auth/register').send({ ...newPlayer(), ...overrides });
  }

  login(email: string, password = PASSWORD) {
    return this.http.post('/v1/auth/login').send({ email, password });
  }

  refresh(refreshToken: string) {
    return this.http.post('/v1/auth/refresh').send({ refreshToken });
  }

  getProfile(accessToken: string) {
    return this.http.get('/v1/profile').set('Authorization', `Bearer ${accessToken}`);
  }

  patchProfile(accessToken: string, body: object) {
    return this.http.patch('/v1/profile').set('Authorization', `Bearer ${accessToken}`).send(body);
  }

  /** Registers a fresh player and returns their credentials and tokens. */
  async signUp(): Promise<ReturnType<typeof newPlayer> & AuthTokens> {
    const player = newPlayer();
    const response = await this.http.post('/v1/auth/register').send(player).expect(201);
    return { ...player, ...(response.body as AuthTokens) };
  }
}

export function newPlayer() {
  const id = crypto.randomUUID().replaceAll('-', '').slice(0, 14);
  return { email: `${id}@example.com`, password: PASSWORD, displayName: `P${id}` };
}
