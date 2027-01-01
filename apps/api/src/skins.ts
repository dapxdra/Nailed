import {
  FREE_SKIN,
  isComplete,
  MISSION_SKINS,
  MISSIONS,
  type PlayerSkins,
  type Progress,
} from '@nailed/contracts';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Context } from './context.ts';
import type { Database, Transaction } from './db/client.ts';
import { playerSkins, runs } from './db/schema.ts';
import { ApiError } from './errors.ts';

/** From the results that the server calculated, never from what the client says. */
async function readProgress(db: Database | Transaction, playerId: string): Promise<Progress> {
  const [progress] = await db
    .select({
      platforms: sql<number>`coalesce(max(${runs.platformsReached}), 0)::int`,
      rescues: sql<number>`coalesce(sum(${runs.rescues}), 0)::int`,
      streak: sql<number>`coalesce(max(${runs.bestStreak}), 0)::int`,
    })
    .from(runs)
    .where(and(eq(runs.playerId, playerId), eq(runs.status, 'finished')));
  if (!progress) throw new Error('The progress was not calculated');
  return progress;
}

/** Unlocks what the player has earned and says how their missions are. Repeating it is safe. */
export async function updateSkins(
  db: Database | Transaction,
  playerId: string,
  unlockedAt: Date,
): Promise<PlayerSkins> {
  const progress = await readProgress(db, playerId);
  const read = () =>
    db
      .select({ skin: playerSkins.skin, selected: playerSkins.selected })
      .from(playerSkins)
      .where(eq(playerSkins.playerId, playerId))
      .orderBy(asc(playerSkins.unlockedAt), asc(playerSkins.skin));
  let owned = await read();
  const earned = MISSION_SKINS.filter(
    (id) => isComplete(MISSIONS[id], progress) && !owned.some(({ skin }) => skin === id),
  );
  if (earned.length > 0) {
    await db
      .insert(playerSkins)
      .values(earned.map((skin) => ({ playerId, skin, unlockedAt })))
      .onConflictDoNothing();
    owned = await read();
  }
  return {
    unlocked: owned.map(({ skin }) => skin),
    selected: owned.find(({ selected }) => selected)?.skin ?? FREE_SKIN,
    progress,
  };
}

export function getSkins({ db, now }: Context, playerId: string): Promise<PlayerSkins> {
  return updateSkins(db, playerId, now());
}

export async function selectSkin(
  { db, now }: Context,
  playerId: string,
  skin: string,
): Promise<PlayerSkins> {
  return db.transaction(async (tx) => {
    const { unlocked, progress } = await updateSkins(tx, playerId, now());
    if (skin !== FREE_SKIN && !unlocked.includes(skin)) throw new ApiError('skin_locked');
    // Every row, so two choices at once go one after the other.
    await tx.update(playerSkins).set({ selected: false }).where(eq(playerSkins.playerId, playerId));
    await tx
      .update(playerSkins)
      .set({ selected: true })
      .where(and(eq(playerSkins.playerId, playerId), eq(playerSkins.skin, skin)));
    return { unlocked, selected: skin, progress };
  });
}

export async function hasSkin(db: Database, playerId: string, skin: string): Promise<boolean> {
  const count = await db.$count(
    playerSkins,
    and(eq(playerSkins.playerId, playerId), eq(playerSkins.skin, skin)),
  );
  return count > 0;
}
