import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { connect, type Database } from './client.ts';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

export async function applyMigrations(db: Database): Promise<void> {
  await migrate(db, { migrationsFolder });
}

if (import.meta.main) {
  // Vercel runs it in every build, but production only changes when a person does it.
  if (process.argv.includes('--only-preview') && process.env['VERCEL_ENV'] !== 'preview') {
    console.log('This is not a preview. The database was not changed.');
    process.exit(0);
  }
  // Without the pool, which does not support everything that a migration may need.
  const url = process.env['DATABASE_URL_UNPOOLED'];
  if (!url) throw new Error('DATABASE_URL_UNPOOLED is missing. See .env.example');
  if (new URL(url).hostname.includes('-pooler')) {
    throw new Error('DATABASE_URL_UNPOOLED has the address of the pool ("-pooler")');
  }
  const db = connect(url);
  await applyMigrations(db);
  await db.$client.end();
  console.log('Migrations applied');
}
