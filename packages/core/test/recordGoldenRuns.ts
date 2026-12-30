/**
 * Writes the golden runs. Only run it after bumping RULES_VERSION on purpose:
 * `pnpm record-golden-runs`.
 */
import { writeFileSync } from 'node:fs';
import { RULES_VERSION, runReplay, type Replay } from '../src/index.ts';
import { playBot } from './bot.ts';
import { TraceHash } from './traceHash.ts';

const options = [
  { seed: 1, nailChance: 0, mistakeChance: 0, maxPlatforms: 120, perfectChance: 1 },
  { seed: 2, nailChance: 1, mistakeChance: 0, maxPlatforms: 40 },
  { seed: 3, nailChance: 0.4, mistakeChance: 0, maxPlatforms: 120, perfectChance: 0.6 },
  { seed: 42, nailChance: 0.3, mistakeChance: 0.03, maxPlatforms: 80 },
  { seed: 1234, nailChance: 0.8, mistakeChance: 0.1, maxPlatforms: 80 },
  { seed: 987654321, nailChance: 0.4, mistakeChance: 0.05, maxPlatforms: 80 },
  { seed: 4294967295, nailChance: 0.2, mistakeChance: 0.02, maxPlatforms: 80 },
  { seed: 0, nailChance: 1, mistakeChance: 0.2, maxPlatforms: 80 },
];

const runs = options.map((option) => {
  const { inputs } = playBot(option);
  const replay: Replay = { rulesVersion: RULES_VERSION, seed: option.seed, inputs };
  const hash = new TraceHash();
  const result = runReplay(replay, 1_000_000, (simulation) => hash.add(simulation));
  return {
    replay,
    expected: {
      ticks: result.tick,
      platforms: result.platformsReached,
      rescues: result.rescues,
      score: result.score.points,
      bestStreak: result.score.bestStreak,
      trace: hash.value,
    },
  };
});

writeFileSync(
  new URL('./fixtures/goldenRuns.json', import.meta.url),
  `[\n${runs.map((run) => JSON.stringify(run)).join(',\n')}\n]\n`,
);
console.table(runs.map((run) => ({ seed: run.replay.seed, ...run.expected })));
