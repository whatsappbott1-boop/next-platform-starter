import { Redis } from 'ioredis';
import { recreateDatabase, runMigrations } from './database.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './services.js';

export default async function setup(): Promise<void> {
  await recreateDatabase(TEST_DATABASE_URL);
  await runMigrations(TEST_DATABASE_URL, 'up');

  const redis = new Redis(TEST_REDIS_URL);
  const keys = await redis.keys('rl:*');
  if (keys.length > 0) await redis.del(...keys);
  redis.disconnect();
}
