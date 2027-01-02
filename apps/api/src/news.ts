import { NEWS_RANKS, type News } from '@nailed/contracts';
import { and, asc, eq, gt } from 'drizzle-orm';
import { after, SECOND, type Context } from './context.ts';
import type { Transaction } from './db/client.ts';
import type { runs } from './db/schema.ts';
import { players, recordNews } from './db/schema.ts';
import { countScores, type Table } from './leaderboard.ts';

/** Older than this it is no longer news. */
const NEWS_DURATION = 60 * SECOND;
/** More planes than these would not fit in that time. */
const MAX_NEWS = 5;
/** Seconds that Vercel repeats the same answer to everybody, without asking the database. */
export const NEWS_CACHE_SECONDS = 5;

/** What a run did in the global table. Without a previous best, the player had no rank. */
interface Climb {
  readonly rankBefore: number | null;
  readonly rank: number;
}

/** Whether somebody was overtaken, or the first one beat their own record. */
async function isNews(tx: Transaction, table: Table, { rankBefore, rank }: Climb) {
  if (rank > NEWS_RANKS) return false;
  if (rankBefore !== null) return rank < rankBefore || rank === 1;
  // A new player in the last place has overtaken nobody.
  return (await countScores(tx, table)) > rank;
}

/** After saving a new best in the global table. */
export async function announce(
  tx: Transaction,
  table: Table,
  run: Pick<typeof runs.$inferSelect, 'id' | 'playerId'>,
  climb: Climb,
  points: number,
  createdAt: Date,
): Promise<void> {
  if (!(await isNews(tx, table, climb))) return;
  const { id: runId, playerId } = run;
  const { rulesVersion } = table;
  await tx
    .insert(recordNews)
    .values({ runId, playerId, rulesVersion, points, rank: climb.rank, createdAt });
}

export async function getNews({ db, now }: Context, rulesVersion: number): Promise<News> {
  const records = await db
    .select({
      runId: recordNews.runId,
      // The current one, in case they have changed it.
      nickname: players.nickname,
      points: recordNews.points,
      rank: recordNews.rank,
    })
    .from(recordNews)
    .innerJoin(players, eq(players.id, recordNews.playerId))
    .where(
      and(
        eq(recordNews.rulesVersion, rulesVersion),
        gt(recordNews.createdAt, after(now(), -NEWS_DURATION)),
      ),
    )
    .orderBy(asc(recordNews.createdAt))
    .limit(MAX_NEWS);
  return { records };
}
