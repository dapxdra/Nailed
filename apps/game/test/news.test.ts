import type { RecordNews } from '@nailed/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { Api } from '../src/online/api.ts';
import { NewsFeed } from '../src/online/NewsFeed.ts';
import { Online, type OnlineStorage } from '../src/online/Online.ts';

const SECOND = 1000;

function record(number: number): RecordNews {
  const runId = `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
  return { runId, nickname: `Player ${number}`, points: number * 10, rank: 1 };
}

describe('news of the other players', () => {
  let now: number;
  let records: RecordNews[];
  let connected: boolean;
  let requests: Request[];
  let feed: NewsFeed;
  const fetcher = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    requests.push(new Request(new URL(String(url), 'http://localhost'), init));
    if (!connected) throw new TypeError('Failed to fetch');
    return Response.json({ records });
  };
  const takeAll = () => {
    const taken = [];
    for (let next = feed.take(); next; next = feed.take()) taken.push(next.nickname);
    return taken;
  };

  beforeEach(() => {
    now = 1_000_000;
    records = [];
    connected = true;
    requests = [];
    feed = new NewsFeed(new Api('', fetcher), () => now);
  });

  it('asks every 15 seconds, without a session', async () => {
    for (let i = 0; i < 31; i++) {
      await feed.update();
      now += SECOND;
    }
    expect(requests).toHaveLength(3);
    // With a session, Vercel would not repeat the answer to everybody.
    expect(requests.some(({ headers }) => headers.has('Authorization'))).toBe(false);
  });

  it('gives each record once, in order', async () => {
    records = [record(1), record(2)];
    await feed.update();
    now += 15 * SECOND;
    records = [record(1), record(2), record(3)];
    await feed.update();
    expect(takeAll()).toEqual(['Player 1', 'Player 2', 'Player 3']);
    now += 15 * SECOND;
    await feed.update();
    expect(takeAll()).toEqual([]);
  });

  it('skips the ones of the player', async () => {
    feed.ignore(record(1).runId);
    records = [record(1), record(2)];
    await feed.update();
    expect(takeAll()).toEqual(['Player 2']);
  });

  it('forgets what waited too long', async () => {
    records = [record(1)];
    await feed.update();
    now += 45 * SECOND;
    records = [record(2)];
    await feed.update();
    now += 20 * SECOND;
    expect(takeAll()).toEqual(['Player 2']);
  });

  it('goes on after losing the connection', async () => {
    connected = false;
    records = [record(1)];
    await feed.update();
    expect(takeAll()).toEqual([]);
    connected = true;
    now += 15 * SECOND;
    await feed.update();
    expect(takeAll()).toEqual(['Player 1']);
  });

  it('knows the runs that the player sends, even if the answer is lost', async () => {
    const storage: OnlineStorage = {
      loadGuestToken: async () => undefined,
      storeGuestToken: async () => undefined,
      loadPendingRuns: () => undefined,
      storePendingRuns: () => undefined,
    };
    const { runId } = record(1);
    const expiresAt = new Date(now + 3600 * SECOND).toISOString();
    const session = { token: 's'.repeat(24), expiresAt };
    const online = new Online(
      new Api('', async (url) => {
        const path = String(url);
        if (path.endsWith('/guests')) {
          return Response.json({ nickname: 'Me', guestToken: 'g'.repeat(24), session });
        }
        if (path.includes('/news')) return Response.json({ records: [record(1), record(2)] });
        throw new TypeError('Failed to fetch');
      }),
      storage,
      'web',
      () => now,
    );
    const run = { ticks: 100, inputs: [], points: 10 };
    await online.submit({ runId, seed: 7, rulesVersion: 4, expiresAt }, run);
    await online.news.update();
    expect(online.news.take()?.nickname).toBe('Player 2');
    expect(online.news.take()).toBeUndefined();
  });
});
