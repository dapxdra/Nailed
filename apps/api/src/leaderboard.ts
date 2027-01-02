import {
  LEADERBOARD_SIZE,
  type Board,
  type Leaderboard,
  type LeaderboardEntry,
  type Platform,
} from '@nailed/contracts';
import { and, asc, count, desc, eq, gt, lt, or, type SQL } from 'drizzle-orm';
import { DAY, type Context } from './context.ts';
import type { Database, Transaction } from './db/client.ts';
import { bestScores, players } from './db/schema.ts';

export interface Table {
  readonly board: Board;
  readonly period: string;
  readonly rulesVersion: number;
  readonly platform?: Platform | undefined;
}

/** Days start at 00:00 UTC, and weeks on Monday. */
export function periodOf(board: Board, date: Date): string {
  if (board === 'global') return 'all';
  const daysAgo = board === 'weekly' ? (date.getUTCDay() + 6) % 7 : 0;
  return new Date(date.getTime() - daysAgo * DAY).toISOString().slice(0, 10);
}

function inTable({ board, period, rulesVersion, platform }: Table): SQL | undefined {
  return and(
    eq(bestScores.board, board),
    eq(bestScores.period, period),
    eq(bestScores.rulesVersion, rulesVersion),
    platform && eq(bestScores.platform, platform),
  );
}

type Score = Pick<typeof bestScores.$inferSelect, 'points' | 'achievedAt' | 'playerId'>;

/** With the same points, the first one to get them is ahead. */
async function rankOf(db: Database | Transaction, table: Table, score: Score): Promise<number> {
  const { points, achievedAt, playerId } = score;
  const isAhead = or(
    gt(bestScores.points, points),
    and(
      eq(bestScores.points, points),
      or(
        lt(bestScores.achievedAt, achievedAt),
        and(eq(bestScores.achievedAt, achievedAt), lt(bestScores.playerId, playerId)),
      ),
    ),
  );
  const [row] = await db
    .select({ ahead: count() })
    .from(bestScores)
    .where(and(inTable(table), isAhead));
  return (row?.ahead ?? 0) + 1;
}

/** How many players are in a table. */
export async function countScores(db: Database | Transaction, table: Table): Promise<number> {
  return db.$count(bestScores, inTable(table));
}

/** Position of the best score of a player. Null if they have none. */
export async function findRank(
  db: Database | Transaction,
  table: Table,
  playerId: string,
): Promise<number | null> {
  const [score] = await db
    .select()
    .from(bestScores)
    .where(and(inTable(table), eq(bestScores.playerId, playerId)));
  return score ? rankOf(db, table, score) : null;
}

export async function getLeaderboard(
  { db }: Context,
  table: Table,
  playerId: string | undefined,
): Promise<Leaderboard> {
  const query = () =>
    db
      .select({
        playerId: bestScores.playerId,
        nickname: players.nickname,
        points: bestScores.points,
        platforms: bestScores.platformsReached,
        platform: bestScores.platform,
        achievedAt: bestScores.achievedAt,
      })
      .from(bestScores)
      .innerJoin(players, eq(players.id, bestScores.playerId));
  type Row = Awaited<ReturnType<typeof query>>[number];
  // The identifiers of the players never leave the server.
  const toEntry = (
    { nickname, points, platforms, platform, playerId: id }: Row,
    rank: number,
  ): LeaderboardEntry => {
    return { rank, nickname, points, platforms, platform, isYou: id === playerId };
  };

  const rows = await query()
    .where(inTable(table))
    .orderBy(desc(bestScores.points), asc(bestScores.achievedAt), asc(bestScores.playerId))
    .limit(LEADERBOARD_SIZE);
  const entries = rows.map((row, i) => toEntry(row, i + 1));
  if (!playerId) return { entries, you: null };
  const listed = entries.find(({ isYou }) => isYou);
  if (listed) return { entries, you: listed };
  const [own] = await query().where(and(inTable(table), eq(bestScores.playerId, playerId)));
  return { entries, you: own ? toEntry(own, await rankOf(db, table, own)) : null };
}
