import { LEADERBOARD_SIZE } from '@nailed/contracts';
import { and, eq, lt, sql } from 'drizzle-orm';
import { after, DAY, type Context } from './context.ts';
import { challenges, rateLimits, recordNews, runs, sessions } from './db/schema.ts';

const INPUTS_DURATION = 7 * DAY;
/** Few rows each time, so it never makes a player wait. */
const BATCH = 500;

/**
 * Deletes what is no longer useful. It runs now and then after a request, so it does not need a
 * scheduled job.
 */
export async function cleanUp({ db, now }: Context): Promise<void> {
  const yesterday = after(now(), -DAY);
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, yesterday));
  await db.delete(recordNews).where(lt(recordNews.createdAt, yesterday));
  await db.delete(sessions).where(lt(sessions.expiresAt, now()));
  await db.delete(runs).where(and(eq(runs.status, 'open'), lt(runs.expiresAt, yesterday)));
  await db.delete(challenges).where(lt(challenges.expiresAt, now()));
  // The inputs of the best runs are kept to be able to review them, and those of the ghosts.
  await db.execute(sql`
    update runs set inputs = null where id in (
      select id from runs
      where inputs is not null
        and finished_at < ${after(now(), -INPUTS_DURATION).toISOString()}::timestamptz
        and id not in (select run_id from challenges)
        and id not in (
          select run_id from (
            select run_id, row_number() over (
              partition by board, period, rules_version
              order by points desc, achieved_at, player_id
            ) as position
            from best_scores
          ) as ranked
          where position <= ${LEADERBOARD_SIZE}
        )
      limit ${BATCH}
    )`);
}
