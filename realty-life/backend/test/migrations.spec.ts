import { Client } from 'pg';
import { recreateDatabase, runMigrations } from './database.js';
import { TEST_DATABASE_URL } from './services.js';

const url = `${TEST_DATABASE_URL}_migrations`;
let client: Client;

beforeAll(async () => {
  await recreateDatabase(url);
  client = new Client({ connectionString: url });
  await client.connect();
});
afterAll(() => client.end());

const listObjects = async () => {
  const { rows } = await client.query<{ name: string }>(
    `SELECT relname AS name FROM pg_class WHERE relnamespace = 'public'::regnamespace
     UNION ALL SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace ORDER BY 1`,
  );
  return rows.map(({ name }) => name).filter((name) => !name.startsWith('pgmigrations'));
};

it('apply, revert completely, and apply again', async () => {
  await runMigrations(url, 'up');
  const afterUp = await listObjects();
  expect(afterUp).toContain('users');

  await runMigrations(url, 'down');
  expect(await listObjects()).toEqual([]);

  await runMigrations(url, 'up');
  expect(await listObjects()).toEqual(afterUp);
});

it('make audit_logs append-only', async () => {
  await client.query(`INSERT INTO audit_logs (action) VALUES ('test')`);
  for (const statement of [
    `UPDATE audit_logs SET action = 'x'`,
    `DELETE FROM audit_logs`,
    `TRUNCATE audit_logs`,
  ]) {
    await expect(client.query(statement)).rejects.toThrow('audit_logs is append-only');
  }
});
