import { loadEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgres://user:pass@localhost/db',
  REDIS_URL: 'redis://localhost',
  JWT_SECRET: 'x'.repeat(32),
};

it('applies defaults', () => {
  expect(loadEnv(valid)).toMatchObject({ PORT: 3000, ACCESS_TOKEN_TTL_SECONDS: 900, TRUST_PROXY_HOPS: 0 });
});

it('refuses to start without a strong JWT secret, and does not print it', () => {
  expect(() => loadEnv({ ...valid, JWT_SECRET: '' })).toThrow('JWT_SECRET');
  expect(() => loadEnv({ ...valid, JWT_SECRET: 'too-weak' })).toThrow(/^(?!.*too-weak)/s);
});
