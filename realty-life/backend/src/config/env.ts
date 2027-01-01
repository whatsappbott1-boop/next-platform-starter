import { z } from 'zod';

const positiveInt = z.coerce.number().int().positive();

const envSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL_SECONDS: positiveInt.default(900),
  REFRESH_TOKEN_TTL_DAYS: positiveInt.default(30),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  RATE_LIMIT_DEFAULT_PER_MINUTE: positiveInt.default(600),
  RATE_LIMIT_REGISTER_PER_HOUR: positiveInt.default(30),
  RATE_LIMIT_LOGIN_PER_MINUTE: positiveInt.default(60),
  RATE_LIMIT_LOGIN_PER_ACCOUNT_AND_IP: positiveInt.default(10),
  RATE_LIMIT_LOGIN_PER_ACCOUNT: positiveInt.default(100),
});

export type Env = z.infer<typeof envSchema>;
export const ENV = Symbol('ENV');

/** Throws with the names of the offending variables, never their values. */
export function loadEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration:\n  ${problems.join('\n  ')}`);
  }
  return result.data;
}
