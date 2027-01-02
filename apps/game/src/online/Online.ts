import {
  FREE_SKIN,
  googleNonceText,
  MAX_RUN_TICKS,
  type Account,
  type Board,
  type Challenge,
  type Leaderboard,
  type LinkedGoogle,
  type Platform,
  type PlayerSkins,
  type Run,
  type SubmitRun,
  type SubmittedRun,
} from '@nailed/contracts';
import { RULES_VERSION } from '@nailed/core';
import { OnlineError, type Api } from './api.ts';
import { NewsFeed } from './NewsFeed.ts';

/** `outdated`: the server no longer has the rules of this version of the game. */
export type OnlineStatus = 'connecting' | 'online' | 'offline' | 'outdated';

export type SubmitResult =
  | { readonly kind: 'ranked'; readonly ranks: SubmittedRun['ranks'] }
  /** Already in the server, which only says the position the first time. */
  | { readonly kind: 'saved' }
  /** It will be sent when the connection comes back. */
  | { readonly kind: 'queued' }
  | { readonly kind: 'rejected' };

/** What the next run is for. A challenge has the code of its link. */
export type RunGoal =
  | { readonly mode: 'infinite' }
  | { readonly mode: 'daily' }
  | { readonly mode: 'challenge'; readonly challenge: string };

/** Texts that stay in the device between visits. */
export interface OnlineStorage {
  loadGuestToken(): Promise<string | undefined>;
  storeGuestToken(token: string | undefined): Promise<void>;
  loadPendingRuns(): string | undefined;
  storePendingRuns(data: string): void;
}

interface ReadyRun {
  readonly run: Run;
  /** The day when it arrived, in UTC. */
  readonly day: string;
}

interface PendingRun {
  readonly runId: string;
  readonly run: SubmitRun;
  /** Only the runs of the server expire. */
  readonly expiresAt?: string;
  /** Only in a run that started without the server. */
  readonly offline?: { readonly seed: number; readonly rulesVersion: number };
}

/** A run asked for in advance must still have this time to be played and sent. */
const MIN_TIME_LEFT_MS = 90 * 60 * 1000;
/** Without connection it does not insist more often than this. */
const RETRY_MS = 15_000;
const MAX_PENDING = 50;

/** Days change at 00:00 UTC for everybody. */
export function dayOf(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

function keyOf(goal: RunGoal): string {
  return goal.mode === 'challenge' ? goal.challenge : goal.mode;
}

/** Everything about the server. The game never waits for it: without connection it plays alone. */
export class Online {
  status: OnlineStatus = 'connecting';
  nickname = '';
  /** Other accounts that open this one, such as `google`. A guest has none. */
  linked: readonly string[] = [];
  /** Called when the server says who the player is. */
  onAccount: (account: Account) => void = () => undefined;
  /** Called after any change of the status or the nickname, and when a run is ready. */
  onChange: () => void = () => undefined;
  /** Called when the server says what the player has unlocked. */
  onSkins: (skins: PlayerSkins) => void = () => undefined;

  readonly news: NewsFeed;
  readonly #api: Api;
  readonly #storage: OnlineStorage;
  readonly #platform: Platform;
  readonly #now: () => number;
  #session: string | undefined;
  #signingIn: Promise<string> | undefined;
  /** What the player is playing, to have the next run ready. */
  #goal: RunGoal = { mode: 'infinite' };
  /** The next run of each goal. */
  readonly #ready = new Map<string, ReadyRun>();
  readonly #fetching = new Set<string>();
  #lastFailure = -Infinity;
  #pending: PendingRun[];
  readonly #sending = new Map<string, Promise<SubmitResult>>();
  /** The skin of the player in this device. The server has to know it. */
  #skin: string | undefined;
  /** Whether the server has already said what the player has unlocked. */
  #knowsSkins = false;
  #askingSkins: Promise<void> | undefined;

  constructor(api: Api, storage: OnlineStorage, platform: Platform, now = () => Date.now()) {
    this.#api = api;
    this.#storage = storage;
    this.#platform = platform;
    this.#now = now;
    this.news = new NewsFeed(api, now);
    this.#pending = parsePending(storage.loadPendingRuns());
  }

  /** Whether there is a run ready. The one of a daily challenge only serves on its day. */
  hasRun(goal: RunGoal): boolean {
    const ready = this.#ready.get(keyOf(goal));
    if (!ready || !this.isUseful(ready.run)) return false;
    return goal.mode !== 'daily' || ready.day === dayOf(this.#now());
  }

  /** The run asked for in advance, if there is one. It also asks for the following one. */
  takeRun(goal: RunGoal): Run | undefined {
    const run = this.hasRun(goal) ? this.#ready.get(keyOf(goal))?.run : undefined;
    this.#ready.delete(keyOf(goal));
    void this.prepare(goal);
    return run;
  }

  /** Connects if needed, asks for the next run and sends what is pending. */
  async prepare(goal = this.#goal): Promise<void> {
    this.#goal = goal;
    const key = keyOf(goal);
    if (this.#fetching.has(key) || this.status === 'outdated') return;
    if (this.hasRun(goal)) return this.#sendPending();
    if (this.#now() - this.#lastFailure < RETRY_MS) return;
    this.#fetching.add(key);
    try {
      const run = await this.#withSession((token) =>
        this.#api.createRun(token, {
          ...goal,
          platform: this.#platform,
          rulesVersion: RULES_VERSION,
        }),
      );
      this.#ready.set(key, { run, day: dayOf(this.#now()) });
    } catch (error) {
      this.#lastFailure = this.#now();
      const code = codeOf(error);
      // The link of a challenge may expire while somebody plays it.
      const isGone = code === 'not_found' || code === 'expired';
      this.#setStatus(code === 'unsupported_version' ? 'outdated' : isGone ? 'online' : 'offline');
      return;
    } finally {
      this.#fetching.delete(key);
    }
    // The game may use it at once, which asks for the following one.
    this.status = 'online';
    this.onChange();
    await this.#sendPending();
    if (this.#knowsSkins) return;
    // Two goals may be ready at the same time.
    this.#askingSkins ??= this.#useSkins((token) => this.#api.getSkins(token));
    await this.#askingSkins.finally(() => (this.#askingSkins = undefined));
  }

  /** The connection may be back: it tries at once. */
  retry(): void {
    this.#lastFailure = -Infinity;
    void this.prepare();
  }

  async submit({ runId, expiresAt }: Run, run: SubmitRun): Promise<SubmitResult> {
    if (run.ticks > MAX_RUN_TICKS) return { kind: 'rejected' };
    // Saved first, so closing the game now does not lose it.
    const pending = { runId, expiresAt, run };
    this.#setPending([...this.#pending, pending].slice(-MAX_PENDING));
    return this.#send(pending);
  }

  /** For a run that started without the server. It only counts for the missions. */
  submitOffline(seed: number, run: SubmitRun): Promise<SubmitResult> {
    const runId = createId();
    const pending = { runId, run, offline: { seed, rulesVersion: RULES_VERSION } };
    this.#setPending([...this.#pending, pending].slice(-MAX_PENDING));
    return this.#send(pending);
  }

  /** The one that the player has now in this device. */
  selectSkin(skin: string): void {
    this.#skin = skin;
    // Otherwise it goes with the first connection.
    if (this.#knowsSkins) void this.#useSkins((token) => this.#api.selectSkin(token, skin));
  }

  async getLeaderboard(board: Board, platform: Platform | undefined): Promise<Leaderboard> {
    return this.#withSession((token) =>
      this.#api.getLeaderboard(token, board, RULES_VERSION, platform),
    );
  }

  /** The code of the link to play the same run. The server must already have it. */
  async createChallenge(runId: string, skin: string): Promise<string> {
    const { code } = await this.#withSession((token) =>
      this.#api.createChallenge(token, { runId, skin }),
    );
    return code;
  }

  getChallenge(code: string): Promise<Challenge> {
    return this.#api.getChallenge(code);
  }

  async rename(nickname: string): Promise<void> {
    const me = await this.#withSession((token) => this.#api.rename(token, nickname));
    this.nickname = me.nickname;
    this.onChange();
  }

  /** To ask Google for a credential that only serves in this session. */
  async getGoogleNonce(): Promise<string> {
    const token = this.#session ?? (await this.#signIn());
    const text = new TextEncoder().encode(googleNonceText(token));
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', text));
    const base64 = btoa(String.fromCharCode(...hash));
    return base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  }

  /** Nothing changes if the account of Google has another player, unless `merge` accepts it. */
  async linkGoogle(credential: string, merge: boolean): Promise<LinkedGoogle> {
    const answer = await this.#withSession((token) =>
      this.#api.linkGoogle(token, credential, merge),
    );
    if (answer.status === 'linked') {
      this.#receiveAccount(answer.account);
      this.onChange();
      // It may have those of two players now.
      await this.#useSkins((token) => this.#api.getSkins(token));
    }
    return answer;
  }

  /** Only with a linked account. Playing again creates another guest. */
  async signOut(): Promise<void> {
    await this.#sendPending();
    const guestToken = await this.#storage.loadGuestToken();
    if (guestToken !== undefined) {
      await this.#withSession((token) => this.#api.signOut(token, guestToken));
    }
    await this.#forget();
    this.onChange();
  }

  /** Playing again creates another guest, without any relation with the deleted one. */
  async deleteAccount(): Promise<void> {
    await this.#withSession((token) => this.#api.deleteAccount(token));
    await this.#forget();
    this.onChange();
  }

  async #forget(): Promise<void> {
    // The server has just answered, so the next player does not have to wait.
    this.#lastFailure = -Infinity;
    this.#session = undefined;
    this.#ready.clear();
    this.#knowsSkins = false;
    this.nickname = '';
    this.linked = [];
    this.#setPending([]);
    await this.#storage.storeGuestToken(undefined);
  }

  async #sendPending(): Promise<void> {
    for (const pending of this.#pending) {
      if ((await this.#send(pending)).kind === 'queued') return;
    }
  }

  /** The same run is never sent twice at once. */
  #send(pending: PendingRun): Promise<SubmitResult> {
    const { runId } = pending;
    let sending = this.#sending.get(runId);
    if (!sending) {
      sending = this.#sendNow(pending).finally(() => this.#sending.delete(runId));
      this.#sending.set(runId, sending);
    }
    return sending;
  }

  async #sendNow(pending: PendingRun): Promise<SubmitResult> {
    const { runId, run, expiresAt, offline } = pending;
    try {
      if (offline) {
        const body = { runId, platform: this.#platform, ...offline, ...run };
        const skins = await this.#withSession((token) => this.#api.submitOfflineRun(token, body));
        this.#removePending(runId);
        this.#setStatus('online');
        this.#receiveSkins(skins);
        return { kind: 'saved' };
      }
      this.news.ignore(runId);
      const { ranks, skins } = await this.#withSession((token) =>
        this.#api.submitRun(token, runId, run),
      );
      this.#removePending(runId);
      this.#setStatus('online');
      this.#receiveSkins(skins);
      return { kind: 'ranked', ranks };
    } catch (error) {
      const code = codeOf(error);
      const canRetry = code === 'offline' || code === 'internal' || code === 'rate_limited';
      const isOld = expiresAt !== undefined && new Date(expiresAt).getTime() <= this.#now();
      if (canRetry && !isOld) {
        if (code === 'offline') this.#setStatus('offline');
        return { kind: 'queued' };
      }
      this.#removePending(runId);
      // The answer that said what it unlocked was lost.
      if (code === 'already_submitted') this.#knowsSkins = false;
      return { kind: code === 'already_submitted' ? 'saved' : 'rejected' };
    }
  }

  #receiveSkins(skins: PlayerSkins): void {
    this.#knowsSkins = true;
    this.onSkins(skins);
    const skin = this.#skin;
    // It was chosen without connection, or before the server knew that it was unlocked.
    if (skin === undefined || skin === skins.selected) return;
    if (skin === FREE_SKIN || skins.unlocked.includes(skin)) this.selectSkin(skin);
  }

  /** The game goes on without the answer, and it asks again in another moment. */
  async #useSkins(request: (token: string) => Promise<PlayerSkins>): Promise<void> {
    try {
      this.#receiveSkins(await this.#withSession(request));
    } catch {
      // The device already has what it needs to play.
    }
  }

  /** Runs something with a session. If the server no longer accepts it, it opens another one. */
  async #withSession<T>(action: (token: string) => Promise<T>): Promise<T> {
    const token = this.#session ?? (await this.#signIn());
    try {
      return await action(token);
    } catch (error) {
      if (codeOf(error) !== 'unauthorized') throw error;
      if (this.#session === token) this.#session = undefined;
      return action(this.#session ?? (await this.#signIn()));
    }
  }

  #signIn(): Promise<string> {
    // Several requests at once share the same session.
    this.#signingIn ??= this.#openSession().finally(() => (this.#signingIn = undefined));
    return this.#signingIn;
  }

  async #openSession(): Promise<string> {
    const guestToken = await this.#storage.loadGuestToken();
    if (guestToken !== undefined) {
      try {
        const { session, ...account } = await this.#api.createSession(guestToken);
        this.#receiveAccount(account);
        return (this.#session = session.token);
      } catch (error) {
        // Only if the server says that the guest does not exist.
        if (codeOf(error) !== 'unauthorized') throw error;
        await this.#forget();
      }
    }
    const guest = await this.#api.createGuest();
    await this.#storage.storeGuestToken(guest.guestToken);
    this.nickname = guest.nickname;
    return (this.#session = guest.session.token);
  }

  #receiveAccount(account: Account): void {
    this.nickname = account.nickname;
    this.linked = account.linked;
    this.onAccount(account);
  }

  /** Whether there is time to play it before it expires. */
  isUseful(run: Run): boolean {
    return new Date(run.expiresAt).getTime() - this.#now() > MIN_TIME_LEFT_MS;
  }

  #removePending(runId: string): void {
    this.#setPending(this.#pending.filter((pending) => pending.runId !== runId));
  }

  #setPending(pending: PendingRun[]): void {
    this.#pending = pending;
    this.#storage.storePendingRuns(JSON.stringify(pending));
  }

  #setStatus(status: OnlineStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onChange();
  }
}

function codeOf(error: unknown): OnlineError['code'] {
  return error instanceof OnlineError ? error.code : 'offline';
}

/** Like `crypto.randomUUID`, which does not exist when a phone opens the game of a computer. */
function createId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // Version 4 and its variant.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const text = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return text.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** The server checks everything again, so here it only has to be a list with identifiers. */
function parsePending(text: string | undefined): PendingRun[] {
  try {
    const list: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(list)
      ? list.filter((item): item is PendingRun => typeof item?.runId === 'string' && item.run)
      : [];
  } catch {
    return [];
  }
}
