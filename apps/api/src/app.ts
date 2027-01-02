import {
  API_PATH,
  boardSchema,
  challengeCodeSchema,
  createChallengeSchema,
  createRunSchema,
  createSessionSchema,
  leaderboardQuerySchema,
  linkGoogleSchema,
  newsQuerySchema,
  selectSkinSchema,
  signOutSchema,
  submitOfflineRunSchema,
  submitRunSchema,
  updateMeSchema,
  type Challenge,
  type CreatedChallenge,
  type CreatedSession,
  type Guest,
  type Leaderboard,
  type LinkedGoogle,
  type Me,
  type News,
  type PlayerSkins,
  type Run,
  type SubmittedRun,
} from '@nailed/contracts';
import { Hono, type Context as Request, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import * as z from 'zod';
import { linkGoogle, signOut } from './accounts.ts';
import { createChallenge, openChallenge } from './challenges.ts';
import { cleanUp } from './cleanUp.ts';
import type { Context } from './context.ts';
import { ApiError } from './errors.ts';
import { getLeaderboard, periodOf } from './leaderboard.ts';
import { getNews, NEWS_CACHE_SECONDS } from './news.ts';
import {
  createGuest,
  deletePlayer,
  findPlayer,
  getNickname,
  rename,
  revokeSession,
  signInGuest,
} from './players.ts';
import { limit } from './rateLimit.ts';
import { createRun, submitOfflineRun, submitRun } from './runs.ts';
import { getSkins, selectSkin } from './skins.ts';
import { keyedHash } from './tokens.ts';

/** The longest run allowed fits in it. */
const MAX_BODY_BYTES = 400 * 1024;
/** How often a request also cleans the database. */
const CLEAN_UP_CHANCE = 0.01;

type Env = { Variables: { playerId: string; token: string } };

async function readBody<T>(c: Request, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await c.req.json().catch(() => undefined);
  return check(schema, body);
}

function check<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError('invalid_request');
  return result.data;
}

function readToken(c: Request): string | undefined {
  return /^Bearer ([\w-]{20,100})$/.exec(c.req.header('Authorization') ?? '')?.[1];
}

export function createApp(context: Context): Hono<Env> {
  const app = new Hono<Env>().basePath(API_PATH);

  /** Vercel writes this header itself, so a client cannot change it. The address is not stored. */
  const address = (c: Request) => {
    const ip = c.req.header('x-real-ip') ?? 'unknown';
    return keyedHash(context.secret, 'address', ip).slice(0, 22);
  };

  const signedIn: MiddlewareHandler<Env> = async (c, next) => {
    const token = readToken(c);
    const playerId = token && (await findPlayer(context, token));
    if (!token || !playerId) throw new ApiError('unauthorized');
    c.set('playerId', playerId);
    c.set('token', token);
    await next();
  };

  app.use(
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: () => {
        throw new ApiError('invalid_request');
      },
    }),
  );
  app.use(async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.onError((error, c) => {
    if (error instanceof ApiError) return c.json({ error: error.code }, error.status);
    if (error instanceof HTTPException) return c.json({ error: 'invalid_request' }, error.status);
    // The details stay in the logs of the server.
    console.error(error);
    return c.json({ error: 'internal' }, 500);
  });
  app.notFound((c) => c.json({ error: 'not_found' }, 404));

  app.post('/guests', async (c) => {
    await limit(context, 'guest', address(c));
    return c.json((await createGuest(context)) satisfies Guest, 201);
  });

  app.post('/sessions', async (c) => {
    await limit(context, 'session', address(c));
    const { guestToken } = await readBody(c, createSessionSchema);
    return c.json((await signInGuest(context, guestToken)) satisfies CreatedSession, 201);
  });

  app.delete('/session', signedIn, async (c) => {
    await revokeSession(context, c.get('token'));
    return c.body(null, 204);
  });

  app.get('/me', signedIn, async (c) => {
    return c.json({ nickname: await getNickname(context, c.get('playerId')) } satisfies Me);
  });

  app.patch('/me', signedIn, async (c) => {
    const playerId = c.get('playerId');
    const { nickname } = await readBody(c, updateMeSchema);
    await limit(context, 'nickname', playerId);
    return c.json({ nickname: await rename(context, playerId, nickname) } satisfies Me);
  });

  app.delete('/me', signedIn, async (c) => {
    await deletePlayer(context, c.get('playerId'));
    return c.body(null, 204);
  });

  app.post('/me/google', signedIn, async (c) => {
    const playerId = c.get('playerId');
    await limit(context, 'link', playerId);
    const body = await readBody(c, linkGoogleSchema);
    const answer = await linkGoogle(context, playerId, c.get('token'), body);
    return c.json(answer satisfies LinkedGoogle);
  });

  app.post('/me/sign-out', signedIn, async (c) => {
    const { guestToken } = await readBody(c, signOutSchema);
    await signOut(context, c.get('playerId'), c.get('token'), guestToken);
    return c.body(null, 204);
  });

  app.get('/me/skins', signedIn, async (c) => {
    return c.json((await getSkins(context, c.get('playerId'))) satisfies PlayerSkins);
  });

  app.put('/me/skin', signedIn, async (c) => {
    const playerId = c.get('playerId');
    const { skin } = await readBody(c, selectSkinSchema);
    await limit(context, 'skin', playerId);
    return c.json((await selectSkin(context, playerId, skin)) satisfies PlayerSkins);
  });

  app.post('/runs', signedIn, async (c) => {
    const playerId = c.get('playerId');
    await limit(context, 'run', playerId);
    const body = await readBody(c, createRunSchema);
    const run = await createRun(context, playerId, body);
    if (Math.random() < CLEAN_UP_CHANCE) await cleanUp(context);
    return c.json(run satisfies Run, 201);
  });

  app.post('/runs/:id/submit', signedIn, async (c) => {
    const playerId = c.get('playerId');
    await limit(context, 'submit', playerId);
    const runId = check(z.uuid(), c.req.param('id'));
    const body = await readBody(c, submitRunSchema);
    return c.json((await submitRun(context, playerId, runId, body)) satisfies SubmittedRun);
  });

  app.post('/runs/offline', signedIn, async (c) => {
    const playerId = c.get('playerId');
    await limit(context, 'submit', playerId);
    const body = await readBody(c, submitOfflineRunSchema);
    return c.json((await submitOfflineRun(context, playerId, body)) satisfies PlayerSkins);
  });

  app.post('/challenges', signedIn, async (c) => {
    const playerId = c.get('playerId');
    await limit(context, 'challenge', playerId);
    const body = await readBody(c, createChallengeSchema);
    return c.json((await createChallenge(context, playerId, body)) satisfies CreatedChallenge, 201);
  });

  // Without a session: whoever has the link can see it.
  app.get('/challenges/:code', async (c) => {
    await limit(context, 'openChallenge', address(c));
    const code = check(challengeCodeSchema, c.req.param('code'));
    return c.json((await openChallenge(context, code)) satisfies Challenge);
  });

  app.get('/leaderboards/:board', async (c) => {
    const board = check(boardSchema, c.req.param('board'));
    const { rulesVersion, platform } = check(leaderboardQuerySchema, c.req.query());
    const token = readToken(c);
    const playerId = token && (await findPlayer(context, token));
    const table = { board, period: periodOf(board, context.now()), rulesVersion, platform };
    return c.json((await getLeaderboard(context, table, playerId)) satisfies Leaderboard);
  });

  // Without a session: everybody gets the same answer, so Vercel can repeat it.
  app.get('/news', async (c) => {
    const { rulesVersion } = check(newsQuerySchema, c.req.query());
    const news = await getNews(context, rulesVersion);
    // It goes before `Cache-Control`, which is for the devices.
    c.header('Vercel-CDN-Cache-Control', `max-age=${NEWS_CACHE_SECONDS}`);
    return c.json(news satisfies News);
  });

  return app;
}
