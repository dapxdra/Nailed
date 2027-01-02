import {
  type Board,
  type CreateRun,
  type PlayerSkins,
  type Run,
  type SubmitOfflineRun,
  type SubmitRun,
  type SubmittedRun,
} from '@nailed/contracts';
import { TICKS_PER_SECOND } from '@nailed/core';
import { and, eq, lt } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import { findChallenge } from './challenges.ts';
import { after, HOUR, SECOND, type Context } from './context.ts';
import type { Transaction } from './db/client.ts';
import { bestScores, runs } from './db/schema.ts';
import { ApiError } from './errors.ts';
import { findRank, periodOf } from './leaderboard.ts';
import { announce } from './news.ts';
import { isSupported, replayRun, type RunResult } from './rules.ts';
import { updateSkins } from './skins.ts';
import { keyedHash } from './tokens.ts';

/** Enough for a run asked for in advance and played with pauses. */
const RUN_DURATION = 3 * HOUR;
/** Clocks of phones are not exact. */
const CLOCK_TOLERANCE = SECOND;

type Mode = (typeof runs.$inferSelect)['mode'];

/** The tables of each mode. The ones whose seed the player knew before have none. */
const BOARDS_OF = {
  infinite: ['global', 'weekly'],
  daily: ['daily'],
  challenge: [],
  offline: [],
} as const satisfies Record<Mode, readonly Board[]>;

/** Nobody can know the seed of a day before it starts, because it depends on the secret. */
function dailySeed(secret: string, day: string): number {
  return Buffer.from(keyedHash(secret, 'daily', day), 'base64url').readUInt32BE();
}

async function chooseSeed(context: Context, run: CreateRun, now: Date): Promise<number> {
  switch (run.mode) {
    case 'infinite':
      return randomInt(2 ** 32);
    case 'daily':
      return dailySeed(context.secret, periodOf('daily', now));
    case 'challenge': {
      const { seed, rulesVersion } = await findChallenge(context, run.challenge);
      if (rulesVersion !== run.rulesVersion) throw new ApiError('unsupported_version');
      return seed;
    }
  }
}

export async function createRun(
  context: Context,
  playerId: string,
  request: CreateRun,
): Promise<Run> {
  const { mode, platform, rulesVersion } = request;
  if (!isSupported(rulesVersion)) throw new ApiError('unsupported_version');
  const startedAt = context.now();
  const expiresAt = after(startedAt, RUN_DURATION);
  const seed = await chooseSeed(context, request, startedAt);
  const [run] = await context.db
    .insert(runs)
    .values({ playerId, mode, platform, rulesVersion, seed, startedAt, expiresAt })
    .returning({ id: runs.id });
  if (!run) throw new Error('The run was not created');
  return { runId: run.id, seed, rulesVersion, expiresAt: expiresAt.toISOString() };
}

/** Checks a run and saves its score, all or nothing. */
export async function submitRun(
  { db, now }: Context,
  playerId: string,
  runId: string,
  submitted: SubmitRun,
): Promise<SubmittedRun> {
  return db.transaction(async (tx) => {
    // Another submission of the same run waits here until this one ends.
    const [run] = await tx
      .select()
      .from(runs)
      .where(and(eq(runs.id, runId), eq(runs.playerId, playerId)))
      .for('update');
    // The run of another player gives no clue of whether it exists.
    if (!run) throw new ApiError('not_found');
    if (run.status !== 'open') throw new ApiError('already_submitted');
    const time = now();
    if (time > run.expiresAt) throw new ApiError('expired');
    const elapsed = time.getTime() - run.startedAt.getTime();
    if ((submitted.ticks / TICKS_PER_SECOND) * SECOND > elapsed + CLOCK_TOLERANCE) {
      throw new ApiError('too_fast');
    }
    if (!isSupported(run.rulesVersion)) throw new ApiError('unsupported_version');
    const result = replayRun(run.rulesVersion, run.seed, submitted);
    if (!result) throw new ApiError('mismatch');

    const { ticks, inputs } = submitted;
    await tx
      .update(runs)
      .set({ status: 'finished', finishedAt: time, ticks, inputs, ...result })
      .where(eq(runs.id, runId));
    const ranks: SubmittedRun['ranks'] = { global: null, weekly: null, daily: null };
    for (const board of BOARDS_OF[run.mode]) {
      const { rulesVersion } = run;
      // A run of the daily challenge that ends after midnight is still of the day of its seed.
      const period = periodOf(board, board === 'daily' ? run.startedAt : time);
      const table = { board, period, rulesVersion };
      const isGlobal = board === 'global';
      const rankBefore = isGlobal ? await findRank(tx, table, playerId) : null;
      const isBest = result.points > 0 && (await saveBest(tx, run, table, result, time));
      const rank = await findRank(tx, table, playerId);
      ranks[board] = rank;
      if (isGlobal && isBest && rank !== null) {
        await announce(tx, table, run, { rankBefore, rank }, result.points, time);
      }
    }
    return { points: result.points, ranks, skins: await updateSkins(tx, playerId, time) };
  });
}

/**
 * Checks a run that started without connection. Nobody knows how long it took, so it only counts
 * for the missions.
 */
export async function submitOfflineRun(
  { db, now }: Context,
  playerId: string,
  { runId, seed, platform, rulesVersion, ...submitted }: SubmitOfflineRun,
): Promise<PlayerSkins> {
  if (!isSupported(rulesVersion)) throw new ApiError('unsupported_version');
  const result = replayRun(rulesVersion, seed, submitted);
  if (!result) throw new ApiError('mismatch');
  const time = now();
  return db.transaction(async (tx) => {
    await tx
      .insert(runs)
      .values({
        id: runId,
        playerId,
        mode: 'offline',
        platform,
        seed,
        rulesVersion,
        status: 'finished',
        startedAt: time,
        expiresAt: time,
        finishedAt: time,
        ticks: submitted.ticks,
        ...result,
      })
      // The answer of the first time was lost.
      .onConflictDoNothing();
    return updateSkins(tx, playerId, time);
  });
}

/** Returns whether it is better than the previous one. */
async function saveBest(
  tx: Transaction,
  run: typeof runs.$inferSelect,
  { board, period }: { board: Board; period: string },
  { points, platformsReached }: RunResult,
  achievedAt: Date,
): Promise<boolean> {
  const { id: runId, playerId, rulesVersion, platform } = run;
  const score = { runId, platform, points, platformsReached, achievedAt };
  const saved = await tx
    .insert(bestScores)
    .values({ playerId, board, period, rulesVersion, ...score })
    .onConflictDoUpdate({
      target: [bestScores.playerId, bestScores.board, bestScores.period, bestScores.rulesVersion],
      set: score,
      // The same points again do not change the date, which decides the ties.
      setWhere: lt(bestScores.points, points),
    })
    .returning({ runId: bestScores.runId });
  return saved.length > 0;
}
