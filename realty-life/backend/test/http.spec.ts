import { Redis } from 'ioredis';
import { newPlayer, TestApp } from './app.js';

describe('error responses', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await TestApp.start();
  });
  afterAll(() => app.stop());

  it('share one shape for framework errors', async () => {
    const post = (body: string) =>
      app.http.post('/v1/auth/login').set('Content-Type', 'application/json').send(body);
    expect((await post('{"email":').expect(400)).body.error.code).toBe('BAD_REQUEST');
    expect((await post(`{"email":"${'a'.repeat(40_000)}"}`).expect(413)).body.error.code).toBe(
      'PAYLOAD_TOO_LARGE',
    );
    expect((await app.http.get('/v1/nope').expect(404)).body.error.code).toBe('NOT_FOUND');
    await app.http.post('/v1/auth/login').expect(422);
  });

  it('reports liveness and readiness', async () => {
    await app.http.get('/health/live').expect(200);
    await app.http.get('/health/ready').expect(200);
  });
});

describe('without Redis', () => {
  let app: TestApp;
  beforeAll(async () => {
    const unreachable = new Redis({ port: 1, lazyConnect: true, enableOfflineQueue: false });
    unreachable.on('error', () => {});
    app = await TestApp.start({}, { redis: unreachable });
  });
  afterAll(() => app.stop());

  it('refuses requests it cannot rate limit, and says it is not ready', async () => {
    const response = await app.login(newPlayer().email).expect(503);
    expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
    await app.http.get('/health/ready').expect(503);
    await app.http.get('/health/live').expect(200);
  });
});

describe('per-IP limits', () => {
  const fromIp = (app: TestApp, ip: string) =>
    app.http.get('/v1/character-catalog').set('X-Forwarded-For', ip);

  it('ignore a forged X-Forwarded-For when no proxy is configured', async () => {
    const app = await TestApp.start({ RATE_LIMIT_REGISTER_PER_HOUR: '2' });
    const register = (ip: string) => app.register().set('X-Forwarded-For', ip);
    try {
      const statuses: number[] = [];
      for (const ip of ['198.51.100.1', '198.51.100.2', '198.51.100.3']) {
        statuses.push((await register(ip)).status);
      }
      // Other test files register from the same address, so only the last result is certain.
      expect(statuses.at(-1)).toBe(429);
    } finally {
      await app.stop();
    }
  });

  it('use the address reported by a configured proxy', async () => {
    const app = await TestApp.start({ TRUST_PROXY_HOPS: '1', RATE_LIMIT_DEFAULT_PER_MINUTE: '2' });
    try {
      await fromIp(app, '198.51.100.10').expect(200);
      await fromIp(app, '198.51.100.10').expect(200);
      await fromIp(app, '198.51.100.10').expect(429);
      await fromIp(app, '203.0.113.5, 198.51.100.10').expect(429);
      await fromIp(app, '198.51.100.11').expect(200);
    } finally {
      await app.stop();
    }
  });
});
