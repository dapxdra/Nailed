import type { CreatedSession, Guest, Session } from '@nailed/contracts';
import { and, eq, gt } from 'drizzle-orm';
import { after, DAY, type Context } from './context.ts';
import type { Database, Transaction } from './db/client.ts';
import { playerIdentities, players, sessions } from './db/schema.ts';
import { ApiError } from './errors.ts';
import { checkNickname, randomNickname } from './nickname.ts';
import { createToken, hashToken } from './tokens.ts';

const SESSION_DURATION = 30 * DAY;

async function openSession(
  db: Database | Transaction,
  playerId: string,
  now: Date,
): Promise<Session> {
  const token = createToken();
  const expiresAt = after(now, SESSION_DURATION);
  await db
    .insert(sessions)
    .values({ tokenHash: hashToken(token), playerId, createdAt: now, expiresAt });
  return { token, expiresAt: expiresAt.toISOString() };
}

export async function createGuest({ db, now }: Context): Promise<Guest> {
  const guestToken = createToken();
  const nickname = randomNickname();
  return db.transaction(async (tx) => {
    const [player] = await tx.insert(players).values({ nickname }).returning({ id: players.id });
    if (!player) throw new Error('The player was not created');
    await tx
      .insert(playerIdentities)
      .values({ playerId: player.id, kind: 'guest', subject: hashToken(guestToken) });
    return { nickname, guestToken, session: await openSession(tx, player.id, now()) };
  });
}

export async function signInGuest(
  { db, now }: Context,
  guestToken: string,
): Promise<CreatedSession> {
  const [player] = await db
    .select({ id: players.id, nickname: players.nickname })
    .from(playerIdentities)
    .innerJoin(players, eq(players.id, playerIdentities.playerId))
    .where(
      and(eq(playerIdentities.kind, 'guest'), eq(playerIdentities.subject, hashToken(guestToken))),
    );
  if (!player) throw new ApiError('unauthorized');
  return { nickname: player.nickname, session: await openSession(db, player.id, now()) };
}

/** The player of a session, if it exists and has not expired. */
export async function findPlayer({ db, now }: Context, token: string): Promise<string | undefined> {
  const [session] = await db
    .select({ playerId: sessions.playerId })
    .from(sessions)
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now())));
  return session?.playerId;
}

export async function revokeSession({ db }: Context, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function getNickname({ db }: Context, playerId: string): Promise<string> {
  const [player] = await db
    .select({ nickname: players.nickname })
    .from(players)
    .where(eq(players.id, playerId));
  if (!player) throw new ApiError('unauthorized');
  return player.nickname;
}

export async function rename({ db }: Context, playerId: string, text: string): Promise<string> {
  const nickname = checkNickname(text);
  await db.update(players).set({ nickname }).where(eq(players.id, playerId));
  return nickname;
}

/** The database deletes the identities, sessions, runs and scores with it. */
export async function deletePlayer({ db }: Context, playerId: string): Promise<void> {
  await db.delete(players).where(eq(players.id, playerId));
}
