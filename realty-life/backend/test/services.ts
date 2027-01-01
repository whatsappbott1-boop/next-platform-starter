/** Throwaway services for the test run. The default credentials match infra/docker-compose.yml. */
export const TEST_DATABASE_URL =
  process.env['TEST_DATABASE_URL'] ?? 'postgres://realty:realty@127.0.0.1:5432/realty_life_test';
export const TEST_REDIS_URL = process.env['TEST_REDIS_URL'] ?? 'redis://127.0.0.1:6379/15';
