import {
  API_PATH,
  challengeSchema,
  createdChallengeSchema,
  createdSessionSchema,
  errorSchema,
  guestSchema,
  leaderboardSchema,
  linkedGoogleSchema,
  meSchema,
  newsSchema,
  playerSkinsSchema,
  runSchema,
  submittedRunSchema,
  type Board,
  type Challenge,
  type CreateChallenge,
  type CreatedChallenge,
  type CreatedSession,
  type CreateRun,
  type ErrorCode,
  type Guest,
  type Leaderboard,
  type LinkedGoogle,
  type Me,
  type News,
  type Platform,
  type PlayerSkins,
  type Run,
  type SubmitOfflineRun,
  type SubmitRun,
  type SubmittedRun,
} from '@nailed/contracts';

const TIMEOUT_MS = 10_000;

export class OnlineError extends Error {
  /** `offline` when there was no answer, or it was not from our server. */
  readonly code: ErrorCode | 'offline';

  constructor(code: ErrorCode | 'offline') {
    super(code);
    this.code = code;
  }
}

interface Schema<T> {
  parse(value: unknown): T;
}

/** One method for each route of the server. All of them fail with an `OnlineError`. */
export class Api {
  readonly #fetch: typeof fetch;
  readonly #origin: string;

  /** The web uses its own origin. Packaged games need the address of the server. */
  constructor(origin = '', fetcher: typeof fetch = (...args) => fetch(...args)) {
    this.#origin = origin;
    this.#fetch = fetcher;
  }

  createGuest(): Promise<Guest> {
    return this.#call(guestSchema, 'POST', '/guests');
  }

  createSession(guestToken: string): Promise<CreatedSession> {
    return this.#call(createdSessionSchema, 'POST', '/sessions', undefined, { guestToken });
  }

  rename(token: string, nickname: string): Promise<Me> {
    return this.#call(meSchema, 'PATCH', '/me', token, { nickname });
  }

  /** `merge` accepts to join the player with the one that the account of Google already has. */
  linkGoogle(token: string, credential: string, merge: boolean): Promise<LinkedGoogle> {
    return this.#call(linkedGoogleSchema, 'POST', '/me/google', token, { credential, merge });
  }

  async signOut(token: string, guestToken: string): Promise<void> {
    await this.#request('POST', '/me/sign-out', token, { guestToken });
  }

  async deleteAccount(token: string): Promise<void> {
    await this.#request('DELETE', '/me', token);
  }

  getSkins(token: string): Promise<PlayerSkins> {
    return this.#call(playerSkinsSchema, 'GET', '/me/skins', token);
  }

  selectSkin(token: string, skin: string): Promise<PlayerSkins> {
    return this.#call(playerSkinsSchema, 'PUT', '/me/skin', token, { skin });
  }

  createRun(token: string, run: CreateRun): Promise<Run> {
    return this.#call(runSchema, 'POST', '/runs', token, run);
  }

  submitRun(token: string, runId: string, run: SubmitRun): Promise<SubmittedRun> {
    return this.#call(submittedRunSchema, 'POST', `/runs/${runId}/submit`, token, run);
  }

  submitOfflineRun(token: string, run: SubmitOfflineRun): Promise<PlayerSkins> {
    return this.#call(playerSkinsSchema, 'POST', '/runs/offline', token, run);
  }

  createChallenge(token: string, challenge: CreateChallenge): Promise<CreatedChallenge> {
    return this.#call(createdChallengeSchema, 'POST', '/challenges', token, challenge);
  }

  getChallenge(code: string): Promise<Challenge> {
    return this.#call(challengeSchema, 'GET', `/challenges/${encodeURIComponent(code)}`);
  }

  getLeaderboard(
    token: string,
    board: Board,
    rulesVersion: number,
    platform: Platform | undefined,
  ): Promise<Leaderboard> {
    const query = new URLSearchParams({ rulesVersion: String(rulesVersion) });
    if (platform) query.set('platform', platform);
    return this.#call(leaderboardSchema, 'GET', `/leaderboards/${board}?${query}`, token);
  }

  /** Without a session: Vercel only repeats the answers of requests that have none. */
  getNews(rulesVersion: number): Promise<News> {
    return this.#call(newsSchema, 'GET', `/news?rulesVersion=${rulesVersion}`);
  }

  async #call<T>(
    schema: Schema<T>,
    method: string,
    path: string,
    token?: string,
    body?: unknown,
  ): Promise<T> {
    const response = await this.#request(method, path, token, body);
    try {
      return schema.parse(await response.json());
    } catch {
      throw new OnlineError('offline');
    }
  }

  async #request(method: string, path: string, token?: string, body?: unknown): Promise<Response> {
    let response: Response;
    try {
      response = await this.#fetch(this.#origin + API_PATH + path, {
        method,
        headers: {
          ...(token !== undefined && { Authorization: `Bearer ${token}` }),
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new OnlineError('offline');
    }
    if (response.ok) return response;
    const answer = errorSchema.safeParse(await response.json().catch(() => undefined));
    throw new OnlineError(answer.success ? answer.data.error : 'offline');
  }
}
