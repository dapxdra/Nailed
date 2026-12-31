import type { Database } from './db/client.ts';

/** What the API needs from outside, so the tests can control it. */
export interface Context {
  readonly db: Database;
  /** Only for the server. It hides what must not be stored or guessed. */
  readonly secret: string;
  now(): Date;
}

export const SECOND = 1000;
export const HOUR = 3600 * SECOND;
export const DAY = 24 * HOUR;

export function after(date: Date, milliseconds: number): Date {
  return new Date(date.getTime() + milliseconds);
}
