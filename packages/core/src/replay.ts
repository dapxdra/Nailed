import { DEFAULT_BALANCE, type Balance } from './balance.ts';
import { Simulation } from './simulation.ts';
import type { InputAction } from './types.ts';

/** `tick` is the number of ticks already simulated when the action happened. */
export interface RecordedInput {
  readonly tick: number;
  readonly action: InputAction;
}

export interface Replay {
  readonly rulesVersion: number;
  readonly seed: number;
  readonly inputs: readonly RecordedInput[];
}

/** Runs a recorded game until it ends or `maxTicks` is reached. */
export function runReplay(
  replay: Replay,
  maxTicks: number,
  onTick?: (simulation: Simulation) => void,
  balance: Readonly<Balance> = DEFAULT_BALANCE,
): Simulation {
  const simulation = new Simulation(replay.seed, balance);
  let nextInput = 0;
  while (simulation.phase !== 'gameOver' && simulation.tick < maxTicks) {
    const actions: InputAction[] = [];
    for (;;) {
      const input = replay.inputs[nextInput];
      if (!input || input.tick > simulation.tick) break;
      actions.push(input.action);
      nextInput++;
    }
    simulation.step(actions);
    onTick?.(simulation);
  }
  return simulation;
}
