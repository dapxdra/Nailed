import { sql } from 'drizzle-orm';
import { connect, type Database } from '../src/db/client.ts';
import { applyMigrations } from '../src/db/migrate.ts';

const url =
  process.env['TEST_DATABASE_URL'] ??
  'postgresql://postgres:postgres@127.0.0.1:5433/nailed_test?application_name=nailed-test';

/** The tests delete everything, so they only accept a database of this computer. */
export function connectForTests(): Database {
  const { hostname, pathname } = new URL(url);
  if (!['localhost', '127.0.0.1'].includes(hostname) || !pathname.endsWith('_test')) {
    throw new Error('The tests only run with a local database whose name ends in "_test"');
  }
  return connect(url);
}

/** Runs once before all the tests: an empty database with the real migrations. */
export default async function setUp(): Promise<void> {
  const db = connectForTests();
  try {
    await db.execute(sql`drop schema if exists public cascade`);
    await db.execute(sql`drop schema if exists drizzle cascade`);
    await db.execute(sql`create schema public`);
    await applyMigrations(db);
  } catch (error) {
    throw new Error('No test database. Start it with "docker compose up -d --wait"', {
      cause: error,
    });
  } finally {
    await db.$client.end();
  }
}
