import {
  API_PATH,
  submitOfflineRunSchema,
  type ErrorCode,
  type PlayerSkins,
  type SubmitRun,
} from '@nailed/contracts';
import { runReplay, RULES_VERSION, Simulation, type InputAction } from '@nailed/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { Api, OnlineError } from '../src/online/api.ts';
import { Online, type OnlineStorage, type RunGoal } from '../src/online/Online.ts';
import { RunRecorder } from '../src/online/RunRecorder.ts';

const HOUR = 60 * 60 * 1000;
const RUN: SubmitRun = { ticks: 100, inputs: [[3, 0]], points: 2 };

/** A server that only knows how to answer. The real one has its own tests. */
class FakeServer {
  connected = true;
  now = Date.parse('2027-01-01T00:00:00Z');
  /** Answer of the next request to a route, such as `POST /runs`. */
  readonly failures = new Map<string, ErrorCode>();
  readonly requests: string[] = [];
  readonly submitted: string[] = [];
  readonly offlineRuns: unknown[] = [];
  skins: PlayerSkins = {
    unlocked: [],
    selected: 'tachu',
    progress: { platforms: 0, rescues: 0, streak: 0 },
  };
  /** What was asked for in each run. */
  readonly bodies: unknown[] = [];
  #count = 0;

  readonly fetch = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const path = String(url).replace(API_PATH, '');
    const route = `${init?.method} ${path.replace(/[\w-]{36}/, ':id').replace(/\?.*/, '')}`;
    this.requests.push(route);
    await Promise.resolve();
    if (!this.connected) throw new TypeError('Failed to fetch');
    const failure = this.failures.get(route);
    if (failure) {
      this.failures.delete(route);
      return Response.json({ error: failure }, { status: 400 });
    }
    const id = String(++this.#count).padStart(12, '0');
    const expiresAt = new Date(this.now + 3 * HOUR).toISOString();
    const session = { token: `session-${id}`.padEnd(24, '-'), expiresAt };
    switch (route) {
      case 'POST /guests':
        return Response.json({ nickname: 'Guest', guestToken: 'g'.repeat(24), session });
      case 'POST /sessions':
        return Response.json({ nickname: 'Known', session });
      case 'POST /challenges':
        return Response.json({ code: 'abcdefghij', expiresAt });
      case 'POST /runs': {
        this.bodies.push(JSON.parse(String(init?.body)));
        const runId = `00000000-0000-4000-8000-${id}`;
        return Response.json({ runId, seed: 7, rulesVersion: RULES_VERSION, expiresAt });
      }
      case 'POST /runs/:id/submit':
        this.submitted.push(path.split('/')[2] ?? '');
        return Response.json({
          points: 2,
          ranks: { global: 3, weekly: 1, daily: null },
          skins: this.skins,
        });
      case 'POST /runs/offline':
        this.offlineRuns.push(JSON.parse(String(init?.body)));
        return Response.json(this.skins);
      case 'GET /me/skins':
        return Response.json(this.skins);
      case 'PUT /me/skin':
        this.skins = { ...this.skins, selected: JSON.parse(String(init?.body)).skin };
        return Response.json(this.skins);
      case 'POST /me/google': {
        const body = JSON.parse(String(init?.body));
        this.bodies.push(body);
        const account = { nickname: 'Saved', linked: ['google'], record: 90 };
        return Response.json(
          body.merge ? { status: 'linked', account } : { status: 'taken', ...account },
        );
      }
      case 'POST /me/sign-out':
        this.bodies.push(JSON.parse(String(init?.body)));
        return new Response(null, { status: 204 });
      case 'DELETE /me':
        return new Response(null, { status: 204 });
      default:
        throw new Error(`Unexpected ${route}`);
    }
  };

  count(route: string): number {
    return this.requests.filter((request) => request === route).length;
  }
}

function createStorage() {
  const data: { guest?: string | undefined; pending?: string } = {};
  const storage: OnlineStorage = {
    loadGuestToken: async () => data.guest,
    storeGuestToken: async (token) => void (data.guest = token),
    loadPendingRuns: () => data.pending,
    storePendingRuns: (pending) => void (data.pending = pending),
  };
  return { data, storage };
}

describe('Online', () => {
  let server: FakeServer;
  let device: ReturnType<typeof createStorage>;
  let online: Online;
  const open = () => new Online(new Api('', server.fetch), device.storage, 'web', () => server.now);
  const INFINITE = { mode: 'infinite' } as const;
  const DAILY = { mode: 'daily' } as const;
  const takeRun = (goal: RunGoal = INFINITE) => {
    const run = online.takeRun(goal);
    if (!run) throw new Error('There is no run');
    return run;
  };

  beforeEach(() => {
    server = new FakeServer();
    device = createStorage();
    online = open();
  });

  it('creates a guest once and has a run ready', async () => {
    await online.prepare();
    expect(online).toMatchObject({ status: 'online', nickname: 'Guest' });
    expect(online.hasRun(INFINITE)).toBe(true);
    online = open();
    await online.prepare();
    expect(online.nickname).toBe('Known');
    expect(server.count('POST /guests')).toBe(1);
  });

  it('links an account of Google, and asks before joining two players', async () => {
    await online.prepare();
    const records: number[] = [];
    online.onAccount = ({ record }) => records.push(record);
    // The same one that the server calculates, for this session.
    const nonce = await online.getGoogleNonce();
    expect(nonce).toMatch(/^[\w-]{43}$/);
    expect(await online.getGoogleNonce()).toBe(nonce);

    const credential = 'c'.repeat(200);
    expect(await online.linkGoogle(credential, false)).toMatchObject({ status: 'taken' });
    expect(online).toMatchObject({ nickname: 'Guest', linked: [] });
    const asked = server.count('GET /me/skins');
    await online.linkGoogle(credential, true);
    expect(online).toMatchObject({ nickname: 'Saved', linked: ['google'] });
    expect(records).toEqual([90]);
    expect(server.count('GET /me/skins')).toBe(asked + 1);
  });

  it('sends what is pending before signing out, and then forgets the player', async () => {
    await online.prepare();
    const run = takeRun();
    server.connected = false;
    await online.submit(run, RUN);
    server.connected = true;
    await online.linkGoogle('c'.repeat(200), true);
    await online.signOut();
    expect(server.submitted).toEqual([run.runId]);
    expect(server.bodies.at(-1)).toEqual({ guestToken: 'g'.repeat(24) });
    expect(online).toMatchObject({ nickname: '', linked: [] });
    expect(device.data.guest).toBeUndefined();
    await online.prepare();
    expect(online.nickname).toBe('Guest');
  });

  it('keeps the account when signing out fails', async () => {
    await online.prepare();
    server.connected = false;
    await expect(online.signOut()).rejects.toThrow();
    expect(device.data.guest).toBe('g'.repeat(24));
    expect(online.nickname).toBe('Guest');
  });

  it('asks for the next run when one is taken', async () => {
    await online.prepare();
    const first = takeRun();
    expect(online.hasRun(INFINITE)).toBe(false);
    await expect.poll(() => online.hasRun(INFINITE)).toBe(true);
    expect(takeRun().runId).not.toBe(first.runId);
  });

  it('asks for another run when the first one is used as soon as it arrives', async () => {
    let first: string | undefined;
    online.onChange = () => {
      if (first === undefined) first = online.takeRun(INFINITE)?.runId;
    };
    await online.prepare();
    await expect.poll(() => online.hasRun(INFINITE)).toBe(true);
    expect(takeRun().runId).not.toBe(first);
  });

  it('does not use a run that is about to expire', async () => {
    await online.prepare();
    server.now += 2 * HOUR;
    expect(online.takeRun(INFINITE)).toBeUndefined();
  });

  it('does not use the daily run of another day', async () => {
    server.now = Date.parse('2027-01-01T23:50:00Z');
    await online.prepare(DAILY);
    expect(online.hasRun(DAILY)).toBe(true);
    expect(online.hasRun(INFINITE)).toBe(false);
    server.now += 11 * 60 * 1000;
    expect(online.takeRun(DAILY)).toBeUndefined();
    await expect.poll(() => online.hasRun(DAILY)).toBe(true);
  });

  it('keeps the runs of each goal apart', async () => {
    const challenge = { mode: 'challenge', challenge: 'abcdefghij' } as const;
    for (const goal of [INFINITE, DAILY, challenge]) await online.prepare(goal);
    expect(server.bodies).toMatchObject([INFINITE, DAILY, challenge]);
    const ids = [INFINITE, DAILY, challenge].map((goal) => takeRun(goal).runId);
    expect(new Set(ids).size).toBe(3);
  });

  it('goes on with a challenge whose link has expired', async () => {
    server.failures.set('POST /runs', 'expired');
    await online.prepare({ mode: 'challenge', challenge: 'abcdefghij' });
    expect(online.status).toBe('online');
  });

  it('makes the link of a challenge', async () => {
    await online.prepare();
    expect(await online.createChallenge(takeRun().runId, 'tachu')).toBe('abcdefghij');
  });

  it('sends a run and says the position', async () => {
    await online.prepare();
    expect(await online.submit(takeRun(), RUN)).toEqual({
      kind: 'ranked',
      ranks: { global: 3, weekly: 1, daily: null },
    });
    expect(device.data.pending).toBe('[]');
  });

  it('keeps a run without connection and sends it in another visit', async () => {
    await online.prepare();
    const run = takeRun();
    server.connected = false;
    expect(await online.submit(run, RUN)).toEqual({ kind: 'queued' });
    expect(online.status).toBe('offline');

    server.connected = true;
    online = open();
    await online.prepare();
    expect(server.submitted).toEqual([run.runId]);
    expect(device.data.pending).toBe('[]');
  });

  it('keeps a run that started without connection for as long as needed', async () => {
    server.connected = false;
    expect(await online.submitOffline(99, RUN)).toEqual({ kind: 'queued' });
    server.now += 30 * 24 * HOUR;
    server.connected = true;
    online = open();
    await online.prepare();
    expect(server.offlineRuns).toHaveLength(1);
    const { runId, ...sent } = submitOfflineRunSchema.parse(server.offlineRuns[0]);
    expect(runId).not.toBe('');
    expect(sent).toEqual({ ...RUN, seed: 99, platform: 'web', rulesVersion: RULES_VERSION });
    expect(device.data.pending).toBe('[]');
  });

  it('says what is unlocked with the first connection and after each run', async () => {
    const received: string[][] = [];
    online.onSkins = ({ unlocked }) => received.push(unlocked);
    await online.prepare();
    expect(received).toEqual([[]]);
    server.skins = { ...server.skins, unlocked: ['pico'] };
    await online.submit(takeRun(), RUN);
    expect(received).toEqual([[], ['pico']]);
    expect(server.count('GET /me/skins')).toBe(1);
  });

  it('tells the server the chosen skin as soon as it can', async () => {
    online.selectSkin('pico');
    await online.prepare();
    // The server has not seen its mission completed yet.
    expect(server.count('PUT /me/skin')).toBe(0);
    server.skins = { ...server.skins, unlocked: ['pico'] };
    await online.submit(takeRun(), RUN);
    await expect.poll(() => server.skins.selected).toBe('pico');
    online.selectSkin('tachu');
    await expect.poll(() => server.skins.selected).toBe('tachu');
    expect(server.count('PUT /me/skin')).toBe(2);
  });

  it('asks once for the skins with two goals at the same time', async () => {
    await Promise.all([online.prepare(INFINITE), online.prepare(DAILY)]);
    expect(server.count('GET /me/skins')).toBe(1);
  });

  it('goes on when the server does not answer about the skins', async () => {
    server.failures.set('GET /me/skins', 'internal');
    await online.prepare();
    expect(online.status).toBe('online');
    expect(online.hasRun(INFINITE)).toBe(true);
  });

  it('forgets a pending run that has expired', async () => {
    await online.prepare();
    const run = takeRun();
    server.connected = false;
    await online.submit(run, RUN);
    server.now += 4 * HOUR;
    online.retry();
    await expect.poll(() => online.status).toBe('offline');
    server.connected = true;
    server.failures.set('POST /runs/:id/submit', 'expired');
    online = open();
    await online.prepare();
    expect(server.submitted).toEqual([]);
    expect(device.data.pending).toBe('[]');
  });

  it('does not send the same run twice at once', async () => {
    await online.prepare();
    const run = takeRun();
    await expect.poll(() => online.hasRun(INFINITE)).toBe(true);
    await Promise.all([online.submit(run, RUN), online.prepare()]);
    expect(server.submitted).toEqual([run.runId]);
  });

  it('knows when a run was saved but the answer was lost', async () => {
    await online.prepare();
    server.failures.set('POST /runs/:id/submit', 'already_submitted');
    expect(await online.submit(takeRun(), RUN)).toEqual({ kind: 'saved' });
  });

  it('does not insist with a rejected run', async () => {
    await online.prepare();
    server.failures.set('POST /runs/:id/submit', 'mismatch');
    expect(await online.submit(takeRun(), RUN)).toEqual({ kind: 'rejected' });
    expect(device.data.pending).toBe('[]');
  });

  it('waits before trying again without connection', async () => {
    server.connected = false;
    await online.prepare();
    expect(online.status).toBe('offline');
    await online.prepare();
    expect(server.requests).toHaveLength(1);
    server.now += 20_000;
    server.connected = true;
    await online.prepare();
    expect(online.status).toBe('online');
  });

  it('opens another session when the old one ends', async () => {
    await online.prepare();
    const run = takeRun();
    await expect.poll(() => online.hasRun(INFINITE)).toBe(true);
    server.failures.set('POST /runs/:id/submit', 'unauthorized');
    expect((await online.submit(run, RUN)).kind).toBe('ranked');
    expect(server.count('POST /sessions')).toBe(1);
  });

  it('stops asking when the version is old', async () => {
    server.failures.set('POST /runs', 'unsupported_version');
    await online.prepare();
    expect(online.status).toBe('outdated');
    online.retry();
    expect(server.count('POST /runs')).toBe(1);
  });

  it('forgets everything with the account', async () => {
    await online.prepare();
    await online.deleteAccount();
    expect(device.data.guest).toBeUndefined();
    expect(online.nickname).toBe('');
    expect(online.hasRun(INFINITE)).toBe(false);
  });

  it.each(['not json', '{}', '[1, null, {}]'])('ignores a damaged list: %s', async (pending) => {
    device.data.pending = pending;
    online = open();
    await online.prepare();
    expect(online.status).toBe('online');
  });

  it('takes a page that is not of the server as no connection', async () => {
    const api = new Api('', async () => new Response('<html></html>'));
    await expect(api.createGuest()).rejects.toEqual(new OnlineError('offline'));
  });
});

describe('RunRecorder', () => {
  const run = {
    runId: '00000000-0000-4000-8000-000000000000',
    seed: 7,
    rulesVersion: RULES_VERSION,
    expiresAt: '2027-01-01T00:00:00Z',
  };

  it('records what the server needs to repeat the run', () => {
    const recorder = new RunRecorder();
    const simulation = new Simulation(run.seed);
    while (simulation.phase !== 'gameOver' && simulation.tick < 20_000) {
      const { phase, power, tick } = simulation;
      const actions: InputAction[] = [];
      if (phase === 'idle' && tick % 7 === 0) actions.push('press');
      if (phase === 'charging' && power > 0.45) actions.push('release');
      recorder.record(tick, actions);
      simulation.step(actions);
    }
    const { ticks, inputs, points } = recorder.finish(simulation);
    const names: InputAction[] = ['press', 'release', 'cancel'];
    const recorded = inputs.map(([tick, code]) => ({ tick, action: names[code] as InputAction }));
    const repeated = runReplay({ ...run, inputs: recorded }, ticks);
    expect(inputs.length).toBeGreaterThan(1);
    expect(repeated.tick).toBe(ticks);
    expect(repeated.score.points).toBe(points);
  });

  it('ends a run that is too long', () => {
    const recorder = new RunRecorder();
    expect(recorder.isFull({ tick: 215_999 })).toBe(false);
    expect(recorder.isFull({ tick: 216_000 })).toBe(true);
  });
});
