import { attachDatabasePool } from '@vercel/functions';
import { Hono } from 'hono';
import { createApp } from './app.ts';
import { connect } from './db/client.ts';
import { GOOGLE_KEYS } from './google.ts';

function read(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. See .env.example`);
  return value;
}

const db = connect(read('DATABASE_URL'));
// Closes the connections that are not in use before the function is suspended.
attachDatabasePool(db.$client);

// Vercel looks for a file that imports Hono and exports the app.
const app = new Hono();
app.route(
  '/',
  createApp({
    db,
    secret: read('API_SECRET'),
    googleKeys: GOOGLE_KEYS,
    now: () => new Date(),
  }),
);
export default app;
