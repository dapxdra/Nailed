import type { Account, LinkedGoogle } from '@nailed/contracts';
import { and, asc, eq, inArray, max, ne, sql } from 'drizzle-orm';
import type { Context } from './context.ts';
import type { Database, Transaction } from './db/client.ts';
import { bestScores, playerIdentities, players, recordNews, runs, sessions } from './db/schema.ts';
import { ApiError } from './errors.ts';
import { readGoogleId } from './google.ts';
import { hashToken } from './tokens.ts';

export async function getAccount(db: Database | Transaction, playerId: string): Promise<Account> {
  const [player] = await db
    .select({ nickname: players.nickname })
    .from(players)
    .where(eq(players.id, playerId));
  if (!player) throw new ApiError('unauthorized');
  const identities = await db
    .select({ kind: playerIdentities.kind })
    .from(playerIdentities)
    .where(and(eq(playerIdentities.playerId, playerId), ne(playerIdentities.kind, 'guest')));
  const [best] = await db
    .select({ points: max(bestScores.points) })
    .from(bestScores)
    .where(and(eq(bestScores.playerId, playerId), eq(bestScores.board, 'global')));
  return {
    nickname: player.nickname,
    linked: identities.map(({ kind }) => kind),
    record: best?.points ?? 0,
  };
}

/** Saves the player in their account of Google, or says that it already has another one. */
export async function linkGoogle(
  context: Context,
  playerId: string,
  sessionToken: string,
  { credential, merge }: { credential: string; merge: boolean },
): Promise<LinkedGoogle> {
  const subject = await readGoogleId(context, credential, sessionToken);
  return context.db.transaction(async (tx) => {
    // If it belongs to somebody, nothing is added.
    await tx
      .insert(playerIdentities)
      .values({ playerId, kind: 'google', subject })
      .onConflictDoNothing();
    const [owner] = await tx
      .select({ id: playerIdentities.playerId })
      .from(playerIdentities)
      .where(and(eq(playerIdentities.kind, 'google'), eq(playerIdentities.subject, subject)));
    // Not added either: the player has another account of Google.
    if (!owner) throw new ApiError('already_linked');
    if (owner.id === playerId) {
      return { status: 'linked', account: await getAccount(tx, playerId) };
    }
    const account = await getAccount(tx, playerId);
    if (account.linked.length > 0) throw new ApiError('already_linked');
    if (!merge) {
      const { nickname, record } = await getAccount(tx, owner.id);
      return { status: 'taken', nickname, record };
    }
    await mergePlayers(tx, playerId, owner.id);
    return { status: 'linked', account: await getAccount(tx, owner.id) };
  });
}

/**
 * Gives everything of a player to another one, and deletes the first. The devices and sessions go
 * too, so whoever was playing goes on without noticing. The skins that it completes are unlocked the
 * next time that they are asked for.
 */
async function mergePlayers(tx: Transaction, from: string, to: string): Promise<void> {
  // Always in the same order, so two at once wait instead of blocking each other.
  await tx
    .select({ id: players.id })
    .from(players)
    .where(inArray(players.id, [from, to]))
    .orderBy(asc(players.id))
    .for('update');
  await tx.update(runs).set({ playerId: to }).where(eq(runs.playerId, from));
  // The best one of each table. In a tie, the first one that was achieved.
  await tx.execute(sql`
    insert into best_scores (
      player_id, board, period, rules_version, run_id, platform, points, platforms_reached, achieved_at
    )
    select
      ${to}::uuid, board, period, rules_version, run_id, platform, points, platforms_reached, achieved_at
    from best_scores where player_id = ${from}
    on conflict (player_id, board, period, rules_version) do update set
      run_id = excluded.run_id,
      platform = excluded.platform,
      points = excluded.points,
      platforms_reached = excluded.platforms_reached,
      achieved_at = excluded.achieved_at
    where (excluded.points, best_scores.achieved_at) > (best_scores.points, excluded.achieved_at)`);
  await tx.execute(sql`
    insert into player_skins (player_id, skin, unlocked_at)
    select ${to}::uuid, skin, unlocked_at from player_skins where player_id = ${from}
    on conflict do nothing`);
  for (const table of [recordNews, playerIdentities, sessions]) {
    await tx.update(table).set({ playerId: to }).where(eq(table.playerId, from));
  }
  await tx.delete(players).where(eq(players.id, from));
}

/** The device forgets the player. A guest could never get back, so it is not allowed. */
export async function signOut(
  { db }: Context,
  playerId: string,
  sessionToken: string,
  guestToken: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const { linked } = await getAccount(tx, playerId);
    if (linked.length === 0) throw new ApiError('invalid_request');
    await tx
      .delete(playerIdentities)
      .where(
        and(
          eq(playerIdentities.playerId, playerId),
          eq(playerIdentities.kind, 'guest'),
          eq(playerIdentities.subject, hashToken(guestToken)),
        ),
      );
    await tx.delete(sessions).where(eq(sessions.tokenHash, hashToken(sessionToken)));
  });
}
