import {
  API_PATH,
  challengeSchema,
  FREE_SKIN,
  GOOGLE_CLIENT_ID,
  googleNonceText,
  createdChallengeSchema,
  createdSessionSchema,
  guestSchema,
  INPUT_CODES,
  leaderboardSchema,
  linkedGoogleSchema,
  meSchema,
  newsSchema,
  playerSkinsSchema,
  runSchema,
  submittedRunSchema,
  type Run,
  type SubmitRun,
} from '@nailed/contracts';
import { RULES_VERSION, type RecordedInput } from '@nailed/core';
import { eq, sql } from 'drizzle-orm';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { playBot, type BotOptions } from '../../../packages/core/test/bot.ts';
import { createApp } from '../src/app.ts';
import { cleanUp } from '../src/cleanUp.ts';
import { DAY, HOUR, SECOND } from '../src/context.ts';
import {
  bestScores,
  challenges,
  playerIdentities,
  playerSkins,
  players,
  rateLimits,
  recordNews,
  runs,
  sessions,
} from '../src/db/schema.ts';
import { hashToken } from '../src/tokens.ts';
import { connectForTests } from './database.ts';

const db = connectForTests();
// A Wednesday.
const START = new Date('2026-06-17T10:00:00Z');
let time = START;
/** They take the place of the ones of Google. */
const google = await generateKeyPair('RS256');
const googleKeys = createLocalJWKSet({
  keys: [{ ...(await exportJWK(google.publicKey)), alg: 'RS256' }],
});
const context = { db, secret: 'secret for tests', googleKeys, now: () => time };
const app = createApp(context);

function wait(milliseconds: number): void {
  time = new Date(time.getTime() + milliseconds);
}

beforeEach(async () => {
  time = START;
  await db.execute(sql`truncate players, rate_limits cascade`);
});
afterAll(() => db.$client.end());

interface Options {
  readonly token?: string;
  readonly body?: unknown;
  readonly ip?: string;
}

async function call(
  method: string,
  path: string,
  { token, body, ip = '203.0.113.7' }: Options = {},
): Promise<{ status: number; body: unknown }> {
  const response = await app.request(API_PATH + path, {
    method,
    headers: {
      'x-real-ip': ip,
      ...(token !== undefined && { Authorization: `Bearer ${token}` }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text === '' ? undefined : (JSON.parse(text) as unknown) };
}

let guests = 0;
/** Each one from another address, so they do not reach the limit. */
async function signUp() {
  const { status, body } = await call('POST', '/guests', { ip: `198.51.100.${guests++}` });
  expect(status).toBe(201);
  const { nickname, guestToken, session } = guestSchema.parse(body);
  return { nickname, guestToken, token: session.token };
}

async function askForRun(token: string, options: object): Promise<Run> {
  const body = { platform: 'web', rulesVersion: RULES_VERSION, ...options };
  const answer = await call('POST', '/runs', { token, body });
  expect(answer.status).toBe(201);
  return runSchema.parse(answer.body);
}

/** The seed of the server is random. With a known one, the tests always play the same run. */
async function startRun(token: string, platform = 'web', seed = 5): Promise<Run> {
  const run = await askForRun(token, { mode: 'infinite', platform });
  await db.update(runs).set({ seed }).where(eq(runs.id, run.runId));
  return { ...run, seed };
}

function encode(inputs: readonly RecordedInput[]): SubmitRun['inputs'] {
  return inputs.map(({ tick, action }) => [tick, INPUT_CODES[action]]);
}

/** Plays a run as a client would. By default it only lands, without perfects. */
function play(run: Run, platforms = 3, options: Partial<BotOptions> = {}): SubmitRun {
  const { inputs, simulation } = playBot({
    seed: run.seed,
    nailChance: 0,
    mistakeChance: 0,
    maxPlatforms: platforms,
    ...options,
  });
  return { ticks: simulation.tick, inputs: encode(inputs), points: simulation.score.points };
}

const submit = (token: string, run: Run, body: unknown) =>
  call('POST', `/runs/${run.runId}/submit`, { token, body });

/** A whole run: it returns the points. */
async function score(token: string, platforms: number, platform = 'web'): Promise<number> {
  const run = await startRun(token, platform);
  const played = play(run, platforms);
  wait(played.ticks * (SECOND / 60));
  const { status } = await submit(token, run, played);
  expect(status).toBe(200);
  return played.points;
}

async function board(name: string, token?: string, query = '') {
  const path = `/leaderboards/${name}?rulesVersion=${RULES_VERSION}${query}`;
  const { status, body } = await call('GET', path, token === undefined ? {} : { token });
  expect(status).toBe(200);
  return leaderboardSchema.parse(body);
}

describe('guests and sessions', () => {
  it('creates a guest without storing any token', async () => {
    const { token, guestToken, nickname } = await signUp();
    const { body } = await call('GET', '/me', { token });
    expect(meSchema.parse(body)).toEqual({ nickname });

    const [identity] = await db.select().from(playerIdentities);
    const [session] = await db.select().from(sessions);
    expect(identity?.subject).toBe(hashToken(guestToken));
    expect(session?.tokenHash).toBe(hashToken(token));
    const stored = JSON.stringify([identity, session, await db.select().from(rateLimits)]);
    for (const secret of [token, guestToken, '198.51.100']) expect(stored).not.toContain(secret);
  });

  it('opens another session with the guest token, and only with it', async () => {
    const { guestToken, nickname } = await signUp();
    const answer = await call('POST', '/sessions', { body: { guestToken } });
    const { session, nickname: same } = createdSessionSchema.parse(answer.body);
    expect(same).toBe(nickname);
    expect((await call('GET', '/me', { token: session.token })).status).toBe(200);
    const wrong = await call('POST', '/sessions', { body: { guestToken: 'x'.repeat(43) } });
    expect(wrong).toEqual({ status: 401, body: { error: 'unauthorized' } });
  });

  it('rejects missing, wrong, expired and revoked sessions', async () => {
    const { token, guestToken } = await signUp();
    expect((await call('GET', '/me')).status).toBe(401);
    // The guest token is not a session.
    expect((await call('GET', '/me', { token: guestToken })).status).toBe(401);
    wait(31 * DAY);
    expect((await call('GET', '/me', { token })).status).toBe(401);

    const other = await signUp();
    expect((await call('DELETE', '/session', { token: other.token })).status).toBe(204);
    expect((await call('GET', '/me', { token: other.token })).status).toBe(401);
  });

  it('deletes the account with everything about it', async () => {
    const { token, guestToken } = await signUp();
    await score(token, 3);
    expect((await call('DELETE', '/me', { token })).status).toBe(204);
    for (const table of [players, playerIdentities, sessions, runs, bestScores]) {
      expect(await db.$count(table)).toBe(0);
    }
    expect((await call('POST', '/sessions', { body: { guestToken } })).status).toBe(401);
  });

  it('changes the nickname', async () => {
    const { token } = await signUp();
    const rename = (nickname: unknown) => call('PATCH', '/me', { token, body: { nickname } });
    expect(await rename('  Íñigo   M. ')).toEqual({ status: 200, body: { nickname: 'Íñigo M.' } });
    expect((await rename('ab')).body).toEqual({ error: 'invalid_nickname' });
    expect((await rename('Hij0puta')).body).toEqual({ error: 'offensive_nickname' });
    expect((await rename(7)).body).toEqual({ error: 'invalid_request' });
  });
});

describe('accounts of Google', () => {
  /** What Google would give to the game, unless something is changed. */
  const sign = (
    session: string,
    subject = 'google-ana',
    {
      key = google.privateKey,
      ...claims
    }: { key?: typeof google.privateKey; [claim: string]: unknown } = {},
  ) => {
    const seconds = Math.floor(time.getTime() / 1000);
    return new SignJWT({
      iss: 'https://accounts.google.com',
      aud: GOOGLE_CLIENT_ID,
      sub: subject,
      iat: seconds,
      exp: seconds + 3600,
      nonce: hashToken(googleNonceText(session)),
      email: 'ana@example.com',
      name: 'Ana Real',
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256' })
      .sign(key);
  };
  const send = (token: string, credential: string, merge?: boolean) =>
    call('POST', '/me/google', { token, body: { credential, merge } });
  const link = async (token: string, subject?: string, merge?: boolean) => {
    const { status, body } = await send(token, await sign(token, subject), merge);
    expect(status).toBe(200);
    return linkedGoogleSchema.parse(body);
  };
  const enter = async (guestToken: string) => {
    const { status, body } = await call('POST', '/sessions', { body: { guestToken } });
    return status === 201 ? createdSessionSchema.parse(body) : status;
  };

  it('saves a guest with their nickname and scores, and nothing else of Google', async () => {
    const ana = await signUp();
    const record = await score(ana.token, 6);
    expect(await enter(ana.guestToken)).toMatchObject({ linked: [], record });
    const account = { nickname: ana.nickname, linked: ['google'], record };
    expect(await link(ana.token)).toEqual({ status: 'linked', account });
    // Again changes nothing.
    expect(await link(ana.token)).toEqual({ status: 'linked', account });
    expect(await enter(ana.guestToken)).toMatchObject(account);
    const stored = JSON.stringify([
      await db.select().from(players),
      await db.select().from(playerIdentities),
    ]);
    expect(stored).toContain('google-ana');
    for (const secret of ['example.com', 'Ana Real']) expect(stored).not.toContain(secret);
  });

  it('rejects credentials that Google did not make for this session', async () => {
    const [ana, leo] = [await signUp(), await signUp()];
    const other = await generateKeyPair('RS256');
    const past = Math.floor(time.getTime() / 1000) - 120;
    const wrong = [
      await sign(ana.token, 'x', { key: other.privateKey }),
      await sign(ana.token, 'x', { aud: 'another-game.apps.googleusercontent.com' }),
      await sign(ana.token, 'x', { iss: 'https://example.com' }),
      await sign(ana.token, 'x', { exp: past }),
      await sign(ana.token, 'x', { nonce: undefined }),
      await sign(ana.token, 'x', { sub: undefined }),
      // Of another player.
      await sign(leo.token),
      `${'a'.repeat(50)}.${'b'.repeat(50)}.${'c'.repeat(50)}`,
    ];
    for (const credential of wrong) {
      expect(await send(ana.token, credential)).toEqual({
        status: 422,
        body: { error: 'invalid_credential' },
      });
    }
    expect((await send('x'.repeat(43), wrong[0] ?? '')).status).toBe(401);
    expect(await db.$count(playerIdentities, eq(playerIdentities.kind, 'google'))).toBe(0);
  });

  it('asks before joining two players, and then keeps the best of both', async () => {
    const ana = await signUp();
    await score(ana.token, 21);
    await link(ana.token);
    const phone = await signUp();
    const low = await score(phone.token, 3);
    const daily = await askForRun(phone.token, { mode: 'daily' });
    const played = play(daily, 4);
    wait(HOUR);
    await submit(phone.token, daily, played);
    const open = await startRun(phone.token);

    const [{ you }] = [await board('global', ana.token)];
    const taken = { status: 'taken', nickname: ana.nickname, record: you?.points };
    expect(await link(phone.token)).toEqual(taken);
    // Nothing has changed.
    expect((await board('global')).entries).toHaveLength(2);
    expect((await board('global', phone.token)).you).toMatchObject({ rank: 2, points: low });

    expect(await link(phone.token, undefined, true)).toEqual({
      status: 'linked',
      account: { nickname: ana.nickname, linked: ['google'], record: you?.points },
    });
    expect(await db.$count(players)).toBe(1);
    // The same session goes on, now with the other player.
    const { entries } = await board('global', phone.token);
    expect(entries).toMatchObject([{ nickname: ana.nickname, points: you?.points, isYou: true }]);
    expect((await board('daily', phone.token)).you).toMatchObject({ points: played.points });
    const skins = await call('GET', '/me/skins', { token: phone.token });
    expect(playerSkinsSchema.parse(skins.body).unlocked).toEqual(['pico']);
    // The run that was open still counts.
    const better = play(open, 24);
    wait(HOUR);
    expect((await submit(phone.token, open, better)).status).toBe(200);
    // Both devices open the same account.
    for (const { guestToken } of [ana, phone]) {
      expect(await enter(guestToken)).toMatchObject({
        nickname: ana.nickname,
        record: better.points,
      });
    }
  });

  it('takes the better score of the device, and the first one in a tie', async () => {
    const ana = await signUp();
    const tied = await score(ana.token, 3);
    await link(ana.token);
    const phone = await signUp();
    expect(await score(phone.token, 3)).toBe(tied);
    const [first] = (await db.select().from(bestScores)).filter(({ board: b }) => b === 'global');
    await link(phone.token, undefined, true);
    const ofGlobal = async () =>
      (await db.select().from(bestScores)).filter(({ board: b }) => b === 'global');
    expect(await ofGlobal()).toMatchObject([{ runId: first?.runId }]);
    const tablet = await signUp();
    const high = await score(tablet.token, 9);
    await link(tablet.token, undefined, true);
    expect(await ofGlobal()).toMatchObject([{ points: high }]);
  });

  it('allows one account of Google for each player', async () => {
    const [ana, leo] = [await signUp(), await signUp()];
    await link(ana.token, 'google-ana');
    await link(leo.token, 'google-leo');
    const error = { status: 409, body: { error: 'already_linked' } };
    for (const subject of ['google-other', 'google-leo']) {
      expect(await send(ana.token, await sign(ana.token, subject), true)).toEqual(error);
    }
    expect(await db.$count(players)).toBe(2);
  });

  it('gives the account of Google to only one of two players at once', async () => {
    const [ana, leo] = [await signUp(), await signUp()];
    const answers = await Promise.all([link(ana.token), link(leo.token)]);
    expect(answers.map(({ status }) => status).sort()).toEqual(['linked', 'taken']);
  });

  it('signs out of one device, and only with an account to get back to', async () => {
    const ana = await signUp();
    const body = { guestToken: ana.guestToken };
    expect((await call('POST', '/me/sign-out', { token: ana.token, body })).status).toBe(400);
    await link(ana.token);
    const phone = await signUp();
    await link(phone.token, undefined, true);
    expect((await call('POST', '/me/sign-out', { token: ana.token, body })).status).toBe(204);
    expect((await call('GET', '/me', { token: ana.token })).status).toBe(401);
    expect(await enter(ana.guestToken)).toBe(401);
    expect(await enter(phone.guestToken)).toMatchObject({ nickname: ana.nickname });
    // And back again.
    const back = await signUp();
    expect(await link(back.token, undefined, true)).toMatchObject({
      account: { nickname: ana.nickname },
    });
  });

  it('forgets the account of Google with the player', async () => {
    const ana = await signUp();
    await link(ana.token);
    await call('DELETE', '/me', { token: ana.token });
    const again = await signUp();
    expect(await link(again.token)).toMatchObject({ account: { nickname: again.nickname } });
  });
});

describe('runs', () => {
  it('accepts a real run and calculates its score', async () => {
    const { token } = await signUp();
    const run = await startRun(token);
    // With rescues and perfects, and a fall at the end.
    const played = play(run, 25, { nailChance: 0.3, perfectChance: 0.5 });
    wait(played.ticks * (SECOND / 60));
    const { status, body } = await submit(token, run, played);
    expect(status).toBe(200);
    expect(submittedRunSchema.parse(body)).toMatchObject({
      points: played.points,
      ranks: { global: 1, weekly: 1, daily: null },
    });
    const [saved] = await db.select().from(runs);
    expect(saved).toMatchObject({
      status: 'finished',
      points: played.points,
      platformsReached: 25,
    });
  });

  it('accepts a run that the player left without falling', async () => {
    const { token } = await signUp();
    const run = await startRun(token);
    const whole = play(run, 5);
    const lastInput = whole.inputs.at(-2)?.[0] ?? 0;
    // Until just before the last jump, which was the fall.
    const left = { ...whole, ticks: lastInput, inputs: whole.inputs.slice(0, -2) };
    wait(HOUR);
    expect((await submit(token, run, left)).status).toBe(200);
  });

  it('rejects altered runs', async () => {
    const { token } = await signUp();
    const run = await startRun(token);
    const played = play(run, 4);
    wait(HOUR);
    const [first, second, ...rest] = played.inputs;
    if (!first || !second) throw new Error('Too few inputs');
    const altered: SubmitRun[] = [
      { ...played, points: played.points + 1 },
      // It charges for longer.
      { ...played, inputs: [first, [second[0] + 20, second[1]], ...rest] },
      // It goes on after falling.
      { ...played, ticks: played.ticks + 1 },
      // Out of order, and after the end.
      { ...played, inputs: [...played.inputs].reverse() },
      { ...played, inputs: [...played.inputs, [played.ticks, 0]] },
      { ...played, inputs: [] },
    ];
    for (const body of altered) {
      expect(await submit(token, run, body)).toEqual({ status: 422, body: { error: 'mismatch' } });
    }
    // The inputs of another seed.
    const other = await startRun(token, 'web', 6);
    wait(HOUR);
    expect((await submit(token, other, played)).body).toEqual({ error: 'mismatch' });
    expect(await db.$count(bestScores)).toBe(0);
  });

  it('rejects what is not a run', async () => {
    const { token } = await signUp();
    const run = await startRun(token);
    const played = play(run);
    wait(HOUR);
    for (const body of [
      undefined,
      {},
      { ...played, ticks: 1.5 },
      { ...played, ticks: 60 ** 4 },
      { ...played, points: -1 },
      { ...played, inputs: [[1, 9]] },
      { ...played, inputs: Array.from({ length: 20_001 }, () => [1, 0]) },
      { ...played, padding: 'x'.repeat(500_000) },
    ]) {
      expect((await submit(token, run, body)).body).toEqual({ error: 'invalid_request' });
    }
    const wrongId = { ...run, runId: 'nothing' };
    expect((await submit(token, wrongId, played)).body).toEqual({ error: 'invalid_request' });
  });

  it('rejects a run faster than real time', async () => {
    const { token } = await signUp();
    const run = await startRun(token);
    const played = play(run, 10);
    wait(played.ticks * (SECOND / 60) * 0.8);
    expect((await submit(token, run, played)).body).toEqual({ error: 'too_fast' });
    wait(played.ticks * (SECOND / 60) * 0.2);
    expect((await submit(token, run, played)).status).toBe(200);
  });

  it('rejects expired, repeated and unknown runs, and those of another player', async () => {
    const [one, two] = [await signUp(), await signUp()];
    const run = await startRun(one.token);
    const played = play(run);
    wait(HOUR);
    const unknown = { ...run, runId: crypto.randomUUID() };
    expect((await submit(one.token, unknown, played)).body).toEqual({ error: 'not_found' });
    expect((await submit(two.token, run, played)).body).toEqual({ error: 'not_found' });
    expect((await submit(one.token, run, played)).status).toBe(200);
    expect(await submit(one.token, run, played)).toEqual({
      status: 409,
      body: { error: 'already_submitted' },
    });

    const late = await startRun(one.token);
    wait(3 * HOUR + SECOND);
    expect(await submit(one.token, late, play(late))).toEqual({
      status: 410,
      body: { error: 'expired' },
    });
  });

  it('gives a different seed to each run', async () => {
    const { token } = await signUp();
    const body = { mode: 'infinite', platform: 'web', rulesVersion: RULES_VERSION };
    const seeds = new Set<number>();
    for (let i = 0; i < 20; i++) {
      seeds.add(runSchema.parse((await call('POST', '/runs', { token, body })).body).seed);
    }
    expect(seeds.size).toBe(20);
  });

  it('rejects a version of the rules that it does not have', async () => {
    const { token } = await signUp();
    for (const rulesVersion of [RULES_VERSION - 1, RULES_VERSION + 1]) {
      const body = { mode: 'infinite', platform: 'web', rulesVersion };
      expect(await call('POST', '/runs', { token, body })).toEqual({
        status: 409,
        body: { error: 'unsupported_version' },
      });
    }
  });

  it('counts once a run submitted several times at once', async () => {
    const { token } = await signUp();
    const run = await startRun(token);
    const played = play(run, 6);
    wait(HOUR);
    const answers = await Promise.all(Array.from({ length: 8 }, () => submit(token, run, played)));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, ...Array(7).fill(409)]);
    expect(await db.$count(runs)).toBe(1);
    expect(await db.$count(bestScores)).toBe(2);
  });

  it('keeps the best of two runs submitted at once', async () => {
    const { token } = await signUp();
    const [low, high] = [await startRun(token), await startRun(token)];
    wait(HOUR);
    const answers = await Promise.all([
      submit(token, high, play(high, 9)),
      submit(token, low, play(low, 2)),
    ]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    expect((await board('global')).entries).toMatchObject([{ points: play(high, 9).points }]);
  });

  it('limits how often they are asked for', async () => {
    const { token } = await signUp();
    const other = await signUp();
    for (let i = 0; i < 40; i++) await startRun(token);
    const body = { mode: 'infinite', platform: 'web', rulesVersion: RULES_VERSION };
    expect(await call('POST', '/runs', { token, body })).toEqual({
      status: 429,
      body: { error: 'rate_limited' },
    });
    await startRun(other.token);
    wait(60 * SECOND);
    await startRun(token);
  });

  it('limits the guests of an address', async () => {
    const statuses = await Promise.all(
      Array.from({ length: 25 }, async () => (await call('POST', '/guests')).status),
    );
    expect(statuses.filter((status) => status === 201)).toHaveLength(20);
    expect(statuses.filter((status) => status === 429)).toHaveLength(5);
  });
});

describe('leaderboards', () => {
  it('orders by points, and by date in a tie', async () => {
    const [ana, leo, eva] = [await signUp(), await signUp(), await signUp()];
    const low = await score(ana.token, 3);
    const high = await score(leo.token, 8);
    // The same as Ana, but later.
    const tied = await score(eva.token, 3);
    expect(tied).toBe(low);

    const { entries, you } = await board('global', eva.token);
    expect(
      entries.map(({ rank, nickname, points, isYou }) => [rank, nickname, points, isYou]),
    ).toEqual([
      [1, leo.nickname, high, false],
      [2, ana.nickname, low, false],
      [3, eva.nickname, tied, true],
    ]);
    expect(you?.rank).toBe(3);
    // Without a session it is only for looking.
    expect((await board('global')).you).toBeNull();
    // Repeating the same points does not lose or win the tie.
    await score(ana.token, 3);
    expect((await board('global', ana.token)).you?.rank).toBe(2);
  });

  it('keeps only the best run of each player', async () => {
    const { token } = await signUp();
    await score(token, 7);
    const run = await startRun(token);
    const played = play(run, 2);
    wait(HOUR);
    const { body } = await submit(token, run, played);
    // The rank is the one of the best score.
    expect(submittedRunSchema.parse(body)).toMatchObject({
      points: played.points,
      ranks: { global: 1, weekly: 1, daily: null },
    });
    expect((await board('global')).entries).toMatchObject([{ platforms: 7 }]);
  });

  it('starts the weekly table on Monday at 00:00 UTC', async () => {
    const { token } = await signUp();
    await score(token, 6);
    time = new Date('2026-06-21T23:59:59Z');
    expect((await board('weekly')).entries).toHaveLength(1);
    time = new Date('2026-06-22T00:00:00Z');
    expect((await board('weekly')).entries).toHaveLength(0);
    await score(token, 2);
    expect((await board('weekly')).entries).toMatchObject([{ platforms: 2 }]);
    expect((await board('global')).entries).toMatchObject([{ platforms: 6 }]);
  });

  it('filters by platform', async () => {
    const [web, steam] = [await signUp(), await signUp()];
    await score(web.token, 5);
    await score(steam.token, 3, 'steam');
    const { entries, you } = await board('global', steam.token, '&platform=steam');
    expect(entries).toMatchObject([{ rank: 1, nickname: steam.nickname, platform: 'steam' }]);
    expect(you?.rank).toBe(1);
    expect((await board('global', steam.token)).you?.rank).toBe(2);
  });

  it('shows the first 100 and the position of anybody else', async () => {
    const last = await signUp();
    await score(last.token, 1);
    const [run] = await db.select().from(runs);
    if (!run) throw new Error('There is no run');
    await db.transaction(async (tx) => {
      const created = await tx
        .insert(players)
        .values(Array.from({ length: 120 }, (_, i) => ({ nickname: `Rival ${i}` })))
        .returning();
      await tx.insert(bestScores).values(
        created.map(({ id }, i) => ({
          playerId: id,
          board: 'global' as const,
          period: 'all',
          rulesVersion: RULES_VERSION,
          runId: run.id,
          platform: 'web' as const,
          points: 1000 - i,
          platformsReached: 50,
          achievedAt: START,
        })),
      );
    });
    const { entries, you } = await board('global', last.token);
    expect(entries).toHaveLength(100);
    expect(entries.at(-1)).toMatchObject({ rank: 100, points: 901 });
    expect(you).toMatchObject({ rank: 121, isYou: true });
  });

  it('rejects tables that do not exist', async () => {
    for (const path of ['/leaderboards/yearly?rulesVersion=4', '/leaderboards/global']) {
      expect((await call('GET', path)).body).toEqual({ error: 'invalid_request' });
    }
    expect(await call('GET', '/other')).toEqual({ status: 404, body: { error: 'not_found' } });
  });
});

describe('news of records', () => {
  const news = async (rulesVersion = RULES_VERSION) => {
    const { status, body } = await call('GET', `/news?rulesVersion=${rulesVersion}`);
    expect(status).toBe(200);
    return newsSchema.parse(body).records;
  };
  /** Players with these platforms, from the first place. Nothing of theirs is news any more. */
  const fillTable = async (platforms: readonly number[]) => {
    const rivals = [];
    for (const amount of platforms) {
      const rival = await signUp();
      await score(rival.token, amount);
      rivals.push(rival);
    }
    wait(61 * SECOND);
    expect(await news()).toEqual([]);
    return rivals;
  };

  it('tells who overtakes one of the first three, only for a minute', async () => {
    await fillTable([12, 9, 6, 3]);
    const ana = await signUp();
    const points = await score(ana.token, 7);
    const [record, ...others] = await news();
    expect(record).toMatchObject({ nickname: ana.nickname, points, rank: 3 });
    expect(others).toEqual([]);
    const [run] = await db
      .select()
      .from(runs)
      .where(eq(runs.id, record?.runId ?? ''));
    expect(run?.points).toBe(points);
    wait(59 * SECOND);
    expect(await news()).toHaveLength(1);
    wait(2 * SECOND);
    expect(await news()).toEqual([]);
  });

  it('says nothing when nobody is overtaken', async () => {
    // Each of the first ones enters in the last place.
    const first = await signUp();
    await score(first.token, 12);
    const second = await signUp();
    await score(second.token, 6);
    expect(await news()).toEqual([]);
    // A better run of the second one, still the second one.
    await score(second.token, 8);
    // A worse one, and the same points again.
    await score(first.token, 4);
    await score(first.token, 12);
    expect(await news()).toEqual([]);
  });

  it('says nothing out of the first three', async () => {
    await fillTable([12, 10, 8, 3]);
    await score((await signUp()).token, 6);
    expect(await news()).toEqual([]);
  });

  it('tells when the first one beats their own record', async () => {
    const [first] = await fillTable([8, 4]);
    await score(first?.token ?? '', 11);
    expect(await news()).toMatchObject([{ nickname: first?.nickname, rank: 1 }]);
  });

  it('tells the oldest first, with the current nickname', async () => {
    await fillTable([6, 3]);
    const [ana, leo] = [await signUp(), await signUp()];
    await score(ana.token, 7);
    await score(leo.token, 9);
    await call('PATCH', '/me', { token: ana.token, body: { nickname: 'Ana Nueva' } });
    const records = await news();
    expect(records.map(({ nickname, rank }) => [nickname, rank])).toEqual([
      ['Ana Nueva', 1],
      [leo.nickname, 1],
    ]);
    // Nothing about a player who is no longer there.
    await call('DELETE', '/me', { token: ana.token });
    expect(await news()).toMatchObject([{ nickname: leo.nickname }]);
  });

  it('separates the versions of the rules, and lets only Vercel keep the answer', async () => {
    await fillTable([6, 3]);
    await score((await signUp()).token, 9);
    expect(await news()).toHaveLength(1);
    expect(await news(RULES_VERSION + 1)).toEqual([]);
    expect((await call('GET', '/news')).body).toEqual({ error: 'invalid_request' });
    const { headers } = await app.request(`${API_PATH}/news?rulesVersion=${RULES_VERSION}`);
    expect(headers.get('Vercel-CDN-Cache-Control')).toBe('max-age=5');
    expect(headers.get('Cache-Control')).toBe('no-store');
    expect(await db.$count(recordNews)).toBeGreaterThan(0);
    wait(2 * DAY);
    await cleanUp(context);
    expect(await db.$count(recordNews)).toBe(0);
  });
});

describe('daily challenge', () => {
  const daily = (token: string, body: object = {}) => askForRun(token, { mode: 'daily', ...body });
  const finish = async (token: string, run: Run, platforms: number) => {
    const played = play(run, platforms);
    wait(played.ticks * (SECOND / 60));
    const { status, body } = await submit(token, run, played);
    expect(status).toBe(200);
    return submittedRunSchema.parse(body);
  };

  it('gives everybody the same seed until 00:00 UTC', async () => {
    const [ana, leo] = [await signUp(), await signUp()];
    const today = await daily(ana.token);
    time = new Date('2026-06-17T23:59:59Z');
    const same = await daily(leo.token, { platform: 'steam' });
    expect(same.seed).toBe(today.seed);
    expect(same.runId).not.toBe(today.runId);
    time = new Date('2026-06-18T00:00:00Z');
    expect((await daily(ana.token)).seed).not.toBe(today.seed);
  });

  it('depends on the secret of the server', async () => {
    const { token } = await signUp();
    const { seed } = await daily(token);
    const other = createApp({ ...context, secret: 'another secret' });
    const answer = await other.request(`${API_PATH}/runs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ mode: 'daily', platform: 'web', rulesVersion: RULES_VERSION }),
    });
    expect(runSchema.parse(await answer.json()).seed).not.toBe(seed);
  });

  it('has its own table, with any number of tries', async () => {
    const [ana, leo] = [await signUp(), await signUp()];
    await finish(ana.token, await daily(ana.token), 2);
    const { ranks } = await finish(leo.token, await daily(leo.token), 4);
    expect(ranks).toEqual({ global: null, weekly: null, daily: 1 });
    await finish(ana.token, await daily(ana.token), 6);
    const { entries, you } = await board('daily', leo.token);
    expect(entries.map(({ nickname, platforms }) => [nickname, platforms])).toEqual([
      [ana.nickname, 6],
      [leo.nickname, 4],
    ]);
    expect(you?.rank).toBe(2);
    expect((await board('global')).entries).toEqual([]);
    expect((await board('weekly')).entries).toEqual([]);
  });

  it('counts a run that ends after midnight for the day of its seed', async () => {
    const { token } = await signUp();
    time = new Date('2026-06-17T23:59:58Z');
    const run = await daily(token);
    expect((await finish(token, run, 5)).ranks.daily).toBe(1);
    expect(time.getUTCDate()).toBe(18);
    expect((await board('daily')).entries).toEqual([]);
    const [saved] = await db.select().from(bestScores);
    expect(saved).toMatchObject({ board: 'daily', period: '2026-06-17' });
  });
});

describe('challenges to a friend', () => {
  const challenge = (token: string, runId: string, skin = 'pico') =>
    call('POST', '/challenges', { token, body: { runId, skin } });
  /** A finished run, and what was sent. */
  const finishRun = async (token: string, platforms = 4) => {
    const run = await startRun(token);
    const played = play(run, platforms);
    wait(HOUR);
    expect((await submit(token, run, played)).status).toBe(200);
    return { run, played };
  };
  const createLink = async (token: string, runId: string) => {
    const { status, body } = await challenge(token, runId);
    expect(status).toBe(201);
    return createdChallengeSchema.parse(body);
  };

  it('gives the same platforms and the original run to whoever has the link', async () => {
    const ana = await signUp();
    const { run, played } = await finishRun(ana.token);
    const { code, expiresAt } = await createLink(ana.token, run.runId);
    expect(new Date(expiresAt).getTime()).toBe(time.getTime() + 30 * DAY);

    const opened = await call('GET', `/challenges/${code}`);
    expect(challengeSchema.parse(opened.body)).toEqual({
      code,
      nickname: ana.nickname,
      // The one that it asked for is still locked.
      skin: FREE_SKIN,
      seed: run.seed,
      rulesVersion: RULES_VERSION,
      platforms: 4,
      ...played,
    });
    // Nothing that identifies the player or lets anybody use the run.
    expect(JSON.stringify(opened.body)).not.toContain(run.runId);
  });

  it('does not count for any table, and can be answered with another challenge', async () => {
    const [ana, leo] = [await signUp(), await signUp()];
    const { run } = await finishRun(ana.token);
    const { code } = await createLink(ana.token, run.runId);
    const answer = await askForRun(leo.token, { mode: 'challenge', challenge: code });
    expect(answer.seed).toBe(run.seed);
    const played = play(answer, 9);
    wait(HOUR);
    const { body } = await submit(leo.token, answer, played);
    expect(submittedRunSchema.parse(body)).toMatchObject({
      points: played.points,
      ranks: { global: null, weekly: null, daily: null },
    });
    for (const name of ['global', 'weekly', 'daily']) {
      const { entries } = await board(name);
      expect(entries.map(({ nickname }) => nickname)).not.toContain(leo.nickname);
    }
    const back = await createLink(leo.token, answer.runId);
    const { body: opened } = await call('GET', `/challenges/${back.code}`);
    expect(opened).toMatchObject({ nickname: leo.nickname, platforms: 9 });
  });

  it('uses the same link for the same run, with more time', async () => {
    const { token } = await signUp();
    const { run } = await finishRun(token);
    const first = await createLink(token, run.runId);
    wait(20 * DAY);
    const second = await createLink(token, run.runId);
    expect(second.code).toBe(first.code);
    expect(new Date(second.expiresAt).getTime()).toBe(time.getTime() + 30 * DAY);
    expect(await db.$count(challenges)).toBe(1);
  });

  it('rejects the runs that cannot be a challenge', async () => {
    const [ana, leo] = [await signUp(), await signUp()];
    const { run } = await finishRun(ana.token);
    const open = await startRun(ana.token);
    const notFound = { status: 404, body: { error: 'not_found' } };
    expect(await challenge(leo.token, run.runId)).toEqual(notFound);
    expect(await challenge(ana.token, open.runId)).toEqual(notFound);
    expect(await challenge(ana.token, crypto.randomUUID())).toEqual(notFound);
    const invalid = { status: 400, body: { error: 'invalid_request' } };
    expect(await challenge(ana.token, run.runId, '<b>')).toEqual(invalid);

    // Its ghost would show how to play the seed of today.
    const today = await askForRun(ana.token, { mode: 'daily' });
    const played = play(today, 3);
    wait(HOUR);
    expect((await submit(ana.token, today, played)).status).toBe(200);
    expect(await challenge(ana.token, today.runId)).toEqual(invalid);

    await db.update(runs).set({ inputs: null }).where(eq(runs.id, run.runId));
    expect((await challenge(ana.token, run.runId)).body).toEqual({ error: 'expired' });
  });

  it('rejects links that are wrong, old or of a deleted player', async () => {
    const [ana, leo] = [await signUp(), await signUp()];
    const { run } = await finishRun(ana.token);
    const { code } = await createLink(ana.token, run.runId);
    expect((await call('GET', '/challenges/short')).body).toEqual({ error: 'invalid_request' });
    expect((await call('GET', '/challenges/AAAAAAAAAA')).body).toEqual({ error: 'not_found' });

    const body = { mode: 'challenge', platform: 'web', rulesVersion: RULES_VERSION };
    const start = (extra: object) =>
      call('POST', '/runs', { token: leo.token, body: { ...body, ...extra } });
    expect((await start({})).body).toEqual({ error: 'invalid_request' });
    expect((await start({ challenge: 'AAAAAAAAAA' })).body).toEqual({ error: 'not_found' });

    const { run: other } = await finishRun(ana.token);
    const { code: deleted } = await createLink(ana.token, other.runId);
    await db.delete(runs).where(eq(runs.id, other.runId));
    expect((await call('GET', `/challenges/${deleted}`)).status).toBe(404);

    wait(30 * DAY - 2 * HOUR);
    expect((await call('GET', `/challenges/${code}`)).status).toBe(200);
    wait(2 * HOUR);
    expect((await call('GET', `/challenges/${code}`)).body).toEqual({ error: 'expired' });
  });
});

describe('missions', () => {
  const skins = async (token: string) => {
    const { status, body } = await call('GET', '/me/skins', { token });
    expect(status).toBe(200);
    return playerSkinsSchema.parse(body);
  };
  const select = (token: string, skin: unknown) =>
    call('PUT', '/me/skin', { token, body: { skin } });
  /** Plays a run and returns the skins that the answer says. */
  const finish = async (token: string, platforms: number, options?: Partial<BotOptions>) => {
    const run = await startRun(token);
    const played = play(run, platforms, options);
    wait(played.ticks * (SECOND / 60));
    const { status, body } = await submit(token, run, played);
    expect(status).toBe(200);
    return submittedRunSchema.parse(body).skins;
  };
  const offline = (options: object = {}, platforms = 20) => {
    const seed = 5;
    const { inputs, simulation } = playBot({
      seed,
      nailChance: 0,
      mistakeChance: 0,
      maxPlatforms: platforms,
    });
    return {
      runId: crypto.randomUUID(),
      platform: 'web',
      rulesVersion: RULES_VERSION,
      seed,
      ticks: simulation.tick,
      inputs: encode(inputs),
      points: simulation.score.points,
      ...options,
    };
  };

  it('starts with only the free skin', async () => {
    const { token } = await signUp();
    expect(await skins(token)).toEqual({
      unlocked: [],
      selected: FREE_SKIN,
      progress: { platforms: 0, rescues: 0, streak: 0 },
    });
    expect((await call('GET', '/me/skins')).status).toBe(401);
  });

  it('unlocks with the platforms of a single run, exactly at the goal', async () => {
    const { token } = await signUp();
    expect((await finish(token, 19)).unlocked).toEqual([]);
    expect((await finish(token, 19)).unlocked).toEqual([]);
    expect((await finish(token, 20)).unlocked).toEqual(['pico']);
    expect((await finish(token, 40)).unlocked).toEqual(['pico']);
    expect((await finish(token, 41)).unlocked).toEqual(['pico', 'copo']);
    expect((await finish(token, 61)).unlocked).toEqual(['pico', 'copo', 'kira']);
    // A worse run takes nothing away.
    expect(await finish(token, 2)).toMatchObject({
      unlocked: ['pico', 'copo', 'kira'],
      progress: { platforms: 61 },
    });
  });

  it('adds the rescues of every run', async () => {
    const { token } = await signUp();
    const first = await finish(token, 9, { nailChance: 1 });
    expect(first).toMatchObject({ unlocked: [], progress: { rescues: 9 } });
    expect((await finish(token, 5, { nailChance: 1 })).progress.rescues).toBe(14);
    expect(await finish(token, 1, { nailChance: 1 })).toMatchObject({
      unlocked: ['lento'],
      progress: { platforms: 9, rescues: 15 },
    });
  });

  it('counts the perfects in a row, not all of them', async () => {
    const { token } = await signUp();
    expect((await finish(token, 9, { perfectChance: 1 })).unlocked).toEqual([]);
    expect(await finish(token, 10, { perfectChance: 1 })).toMatchObject({
      unlocked: ['volta'],
      progress: { streak: 10 },
    });
  });

  it('counts the runs from before the missions', async () => {
    const { token } = await signUp();
    await finish(token, 20);
    await db.delete(playerSkins);
    expect((await skins(token)).unlocked).toEqual(['pico']);
    expect(await db.$count(playerSkins)).toBe(1);
  });

  it('only lets the player use what they have unlocked', async () => {
    const { token } = await signUp();
    expect(await select(token, 'pico')).toEqual({ status: 409, body: { error: 'skin_locked' } });
    expect((await select(token, 'nobody')).body).toEqual({ error: 'skin_locked' });
    expect((await select(token, '<b>')).body).toEqual({ error: 'invalid_request' });
    await finish(token, 41);
    for (const skin of ['pico', 'copo', 'copo', FREE_SKIN, 'pico']) {
      expect((await select(token, skin)).body).toMatchObject({ selected: skin });
      expect((await skins(token)).selected).toBe(skin);
    }
    // Every device at once: one of them wins.
    const answers = await Promise.all(
      ['pico', 'copo', 'pico', 'copo'].map((skin) => select(token, skin)),
    );
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    expect(await db.$count(playerSkins, eq(playerSkins.selected, true))).toBe(1);
  });

  it('shows an unlocked skin in the ghost of a challenge', async () => {
    const { token } = await signUp();
    await finish(token, 20);
    const [run] = await db.select().from(runs);
    const body = { runId: run?.id, skin: 'pico' };
    const link = createdChallengeSchema.parse(
      (await call('POST', '/challenges', { token, body })).body,
    );
    const opened = await call('GET', `/challenges/${link.code}`);
    expect(opened.body).toMatchObject({ skin: 'pico' });
  });

  it('counts a run without connection only for the missions, and once', async () => {
    const { token } = await signUp();
    const body = offline({}, 20);
    const send = (sent: unknown) => call('POST', '/runs/offline', { token, body: sent });
    const answers = await Promise.all([send(body), send(body), send(body)]);
    for (const { status } of answers) expect(status).toBe(200);
    expect(await skins(token)).toMatchObject({ unlocked: ['pico'], progress: { platforms: 20 } });
    expect(await db.$count(runs)).toBe(1);
    expect(await db.$count(bestScores)).toBe(0);
    // Its seed was chosen by the client, so it cannot be a challenge either.
    const challenge = { runId: body.runId, skin: 'pico' };
    expect((await call('POST', '/challenges', { token, body: challenge })).status).toBe(400);
  });

  it('plays the runs without connection again before counting them', async () => {
    const { token } = await signUp();
    const send = async (sent: unknown) =>
      (await call('POST', '/runs/offline', { token, body: sent })).body;
    const real = offline();
    expect(await send({ ...real, points: real.points + 1 })).toEqual({ error: 'mismatch' });
    expect(await send({ ...real, seed: 6 })).toEqual({ error: 'mismatch' });
    expect(await send({ ...real, rulesVersion: 999 })).toEqual({ error: 'unsupported_version' });
    expect(await send({ ...real, runId: 'mine' })).toEqual({ error: 'invalid_request' });
    expect((await skins(token)).progress.platforms).toBe(0);
  });

  it('keeps the skins of each player apart, and deletes them with the account', async () => {
    const [ana, leo] = [await signUp(), await signUp()];
    await finish(ana.token, 20);
    expect((await skins(leo.token)).unlocked).toEqual([]);
    // Sending the run of another player as its own changes nothing.
    const [run] = await db.select().from(runs);
    const body = offline({ runId: run?.id });
    await call('POST', '/runs/offline', { token: leo.token, body });
    expect((await skins(leo.token)).unlocked).toEqual([]);
    await call('DELETE', '/me', { token: ana.token });
    expect(await db.$count(playerSkins)).toBe(0);
  });
});

describe('clean up', () => {
  it('keeps the inputs of a ghost until its link expires', async () => {
    const { token } = await signUp();
    await score(token, 6);
    await score(token, 2);
    const [run] = await db.select().from(runs).where(eq(runs.platformsReached, 2));
    const body = { runId: run?.id, skin: 'tachu' };
    expect((await call('POST', '/challenges', { token, body })).status).toBe(201);
    const withInputs = async () => (await db.select().from(runs)).filter(({ inputs }) => inputs);
    wait(29 * DAY);
    await cleanUp(context);
    expect(await withInputs()).toHaveLength(2);
    wait(2 * DAY);
    await cleanUp(context);
    expect(await withInputs()).toMatchObject([{ platformsReached: 6 }]);
    expect(await db.$count(challenges)).toBe(0);
  });

  it('deletes what is old, except the inputs of the best runs', async () => {
    const { token } = await signUp();
    await score(token, 6);
    await score(token, 2);
    const open = await startRun(token);
    wait(6 * DAY);
    await cleanUp(context);
    const withInputs = async () => (await db.select().from(runs)).filter(({ inputs }) => inputs);
    expect(await withInputs()).toHaveLength(2);
    expect(await db.select().from(runs).where(eq(runs.id, open.runId))).toHaveLength(0);
    expect(await db.$count(rateLimits)).toBe(0);

    wait(2 * DAY);
    await cleanUp(context);
    expect(await withInputs()).toMatchObject([{ platformsReached: 6 }]);
    expect(await db.$count(runs)).toBe(2);
    expect(await db.$count(sessions)).toBe(1);
    wait(30 * DAY);
    await cleanUp(context);
    expect(await db.$count(sessions)).toBe(0);
  });
});
