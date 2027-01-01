import { runner } from 'node-pg-migrate';
import { Client } from 'pg';

/** Drops and creates the database named in `url`. Refuses anything not clearly a test database. */
export async function recreateDatabase(url: string): Promise<void> {
  const name = new URL(url).pathname.slice(1);
  if (!/^[a-z_]+_test(_[a-z]+)?$/.test(name)) throw new Error(`Refusing to recreate database "${name}"`);

  const maintenance = new URL(url);
  maintenance.pathname = '/postgres';
  const client = new Client({ connectionString: maintenance.href });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${name}`);
  } finally {
    await client.end();
  }
}

export async function runMigrations(databaseUrl: string, direction: 'up' | 'down'): Promise<void> {
  await runner({
    databaseUrl,
    dir: 'migrations',
    migrationsTable: 'pgmigrations',
    direction,
    count: Infinity,
    log: () => {},
  });
}
