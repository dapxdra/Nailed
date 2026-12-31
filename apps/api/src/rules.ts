import { INPUT_ACTIONS, type SubmitRun } from '@nailed/contracts';
import { RULES_VERSION, runReplay, type RecordedInput, type Simulation } from '@nailed/core';

type Replay = (seed: number, inputs: readonly RecordedInput[], ticks: number) => Simulation;

/**
 * The rules of every version with published clients. Before changing `core`, copy the old one and
 * add it here, so its runs still count in their own table.
 */
const RULES: ReadonlyMap<number, Replay> = new Map([
  [
    RULES_VERSION,
    (seed: number, inputs: readonly RecordedInput[], ticks: number) =>
      runReplay({ rulesVersion: RULES_VERSION, seed, inputs }, ticks),
  ],
]);

export function isSupported(rulesVersion: number): boolean {
  return RULES.has(rulesVersion);
}

export interface RunResult {
  readonly points: number;
  readonly platformsReached: number;
  readonly rescues: number;
  readonly bestStreak: number;
}

/** Plays the run again. Undefined if it does not go as the client says. */
export function replayRun(
  rulesVersion: number,
  seed: number,
  { inputs, ticks, points }: SubmitRun,
): RunResult | undefined {
  const replay = RULES.get(rulesVersion);
  if (!replay) return undefined;
  const recorded: RecordedInput[] = [];
  let previous = 0;
  for (const [tick, code] of inputs) {
    const action = INPUT_ACTIONS[code];
    if (!action || tick < previous || tick >= ticks) return undefined;
    recorded.push({ tick, action });
    previous = tick;
  }
  const { tick, score, platformsReached, rescues } = replay(seed, recorded, ticks);
  if (tick !== ticks || score.points !== points) return undefined;
  return { points, platformsReached, rescues, bestStreak: score.bestStreak };
}
