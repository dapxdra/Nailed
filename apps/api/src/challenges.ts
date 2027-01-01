import {
  FREE_SKIN,
  type Challenge,
  type CreateChallenge,
  type CreatedChallenge,
} from '@nailed/contracts';
import { and, eq } from 'drizzle-orm';
import { after, DAY, type Context } from './context.ts';
import { challenges, players, runs } from './db/schema.ts';
import { ApiError } from './errors.ts';
import { hasSkin } from './skins.ts';
import { createCode } from './tokens.ts';

const CHALLENGE_DURATION = 30 * DAY;

/** Makes a link from a run of the player. With the same run, it is always the same link. */
export async function createChallenge(
  { db, now }: Context,
  playerId: string,
  { runId, skin: asked }: CreateChallenge,
): Promise<CreatedChallenge> {
  const [run] = await db
    .select({ mode: runs.mode, status: runs.status, points: runs.points, inputs: runs.inputs })
    .from(runs)
    .where(and(eq(runs.id, runId), eq(runs.playerId, playerId)));
  if (run?.status !== 'finished') throw new ApiError('not_found');
  // The ghost would show how to play the seed of today, whose table does count.
  if (run.mode === 'daily' || run.mode === 'offline' || !run.points) {
    throw new ApiError('invalid_request');
  }
  if (!run.inputs) throw new ApiError('expired');

  const createdAt = now();
  const expiresAt = after(createdAt, CHALLENGE_DURATION);
  const skin = (await hasSkin(db, playerId, asked)) ? asked : FREE_SKIN;
  const [challenge] = await db
    .insert(challenges)
    .values({ code: createCode(), runId, skin, createdAt, expiresAt })
    .onConflictDoUpdate({ target: challenges.runId, set: { skin, expiresAt } })
    .returning({ code: challenges.code });
  if (!challenge) throw new Error('The challenge was not created');
  return { code: challenge.code, expiresAt: expiresAt.toISOString() };
}

/** The original run of a link that has not expired. */
export async function findChallenge({ db, now }: Context, code: string) {
  const [found] = await db
    .select({
      expiresAt: challenges.expiresAt,
      skin: challenges.skin,
      nickname: players.nickname,
      seed: runs.seed,
      rulesVersion: runs.rulesVersion,
      points: runs.points,
      platforms: runs.platformsReached,
      ticks: runs.ticks,
      inputs: runs.inputs,
    })
    .from(challenges)
    .innerJoin(runs, eq(runs.id, challenges.runId))
    .innerJoin(players, eq(players.id, runs.playerId))
    .where(eq(challenges.code, code));
  if (!found) throw new ApiError('not_found');
  if (now() > found.expiresAt) throw new ApiError('expired');
  return found;
}

export async function openChallenge(context: Context, code: string): Promise<Challenge> {
  const { nickname, skin, seed, rulesVersion, points, platforms, ticks, inputs } =
    await findChallenge(context, code);
  if (points === null || platforms === null || ticks === null || inputs === null) {
    throw new ApiError('expired');
  }
  return { code, nickname, skin, seed, rulesVersion, points, platforms, ticks, inputs };
}
