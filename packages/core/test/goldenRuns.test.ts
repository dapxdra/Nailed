import { describe, expect, it } from 'vitest';
import { RULES_VERSION, runReplay, type Replay } from '../src/index.ts';
import goldenRuns from './fixtures/goldenRuns.json' with { type: 'json' };
import { TraceHash } from './traceHash.ts';

// This file runs in Node, Chromium and WebKit.
describe('golden runs', () => {
  it.each(goldenRuns)('seed $replay.seed gives the recorded result', ({ replay, expected }) => {
    expect(replay.rulesVersion).toBe(RULES_VERSION);
    const hash = new TraceHash();
    const result = runReplay(replay as Replay, 1_000_000, (simulation) => hash.add(simulation));
    expect({
      ticks: result.tick,
      platforms: result.platformsReached,
      rescues: result.rescues,
      score: result.score.points,
      bestStreak: result.score.bestStreak,
      trace: hash.value,
    }).toEqual(expected);
  });
});
