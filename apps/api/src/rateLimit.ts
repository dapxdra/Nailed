import { sql } from 'drizzle-orm';
import { HOUR, SECOND, type Context } from './context.ts';
import { rateLimits } from './db/schema.ts';
import { ApiError } from './errors.ts';

const MINUTE = 60 * SECOND;

/** The fastest player starts a run every few seconds. */
const LIMITS = {
  guest: { max: 20, window: HOUR },
  session: { max: 60, window: HOUR },
  run: { max: 40, window: MINUTE },
  submit: { max: 40, window: MINUTE },
  link: { max: 20, window: HOUR },
  nickname: { max: 10, window: HOUR },
  skin: { max: 60, window: MINUTE },
  challenge: { max: 30, window: HOUR },
  openChallenge: { max: 60, window: MINUTE },
} as const;

/**
 * Counts one more use, and fails over the limit. `who` is a player or the hash of an address.
 * A single statement, so it is right even with requests at the same time in several functions.
 */
export async function limit(
  { db, now }: Context,
  action: keyof typeof LIMITS,
  who: string,
): Promise<void> {
  const { max, window } = LIMITS[action];
  const windowStart = new Date(Math.floor(now().getTime() / window) * window);
  const [row] = await db
    .insert(rateLimits)
    .values({ key: `${action}:${who}`, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  if (!row || row.count > max) throw new ApiError('rate_limited');
}
