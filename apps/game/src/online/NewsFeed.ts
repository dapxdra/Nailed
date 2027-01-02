import type { RecordNews } from '@nailed/contracts';
import { RULES_VERSION } from '@nailed/core';
import type { Api } from './api.ts';

const ASK_MS = 15_000;
/** News that waited longer than this, behind a pause or other news, are forgotten. */
const FRESH_MS = 60_000;

interface Waiting {
  readonly record: RecordNews;
  readonly arrivedAt: number;
}

/** The records of the other players, while they happen. Without connection there are none. */
export class NewsFeed {
  readonly #api: Api;
  readonly #now: () => number;
  /** Runs that the player already knows: their own, and those of the news that have arrived. */
  readonly #known = new Set<string>();
  #waiting: Waiting[] = [];
  #askedAt = -Infinity;

  constructor(api: Api, now = () => Date.now()) {
    this.#api = api;
    this.#now = now;
  }

  /** For a run of the player, before sending it. */
  ignore(runId: string): void {
    this.#known.add(runId);
  }

  /** Call it at any moment: it only asks the server now and then. */
  async update(): Promise<void> {
    if (this.#now() - this.#askedAt < ASK_MS) return;
    this.#askedAt = this.#now();
    try {
      const { records } = await this.#api.getNews(RULES_VERSION);
      for (const record of records) {
        if (this.#known.has(record.runId)) continue;
        this.#known.add(record.runId);
        this.#waiting.push({ record, arrivedAt: this.#now() });
      }
    } catch {
      // It asks again later.
    }
  }

  /** The next one to show, which is no longer waiting. */
  take(): RecordNews | undefined {
    const oldest = this.#now() - FRESH_MS;
    this.#waiting = this.#waiting.filter(({ arrivedAt }) => arrivedAt > oldest);
    return this.#waiting.shift()?.record;
  }
}
