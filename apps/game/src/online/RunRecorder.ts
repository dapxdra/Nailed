import {
  INPUT_CODES,
  MAX_RUN_INPUTS,
  MAX_RUN_TICKS,
  type Run,
  type SubmitRun,
} from '@nailed/contracts';
import type { InputAction, Simulation } from '@nailed/core';

/** What the player does in a run of the server, which plays it again to check the score. */
export class RunRecorder {
  readonly run: Run;
  readonly #inputs: [number, number][] = [];

  constructor(run: Run) {
    this.run = run;
  }

  /** The run cannot be longer: it has to be sent as it is now. */
  isFull({ tick }: Pick<Simulation, 'tick'>): boolean {
    // Several actions fit in a tick, so it stops a little before.
    return tick >= MAX_RUN_TICKS || this.#inputs.length > MAX_RUN_INPUTS - 100;
  }

  /** Call it before the tick that receives the actions. */
  record(tick: number, actions: readonly InputAction[]): void {
    for (const action of actions) this.#inputs.push([tick, INPUT_CODES[action]]);
  }

  finish({ tick, score }: Pick<Simulation, 'tick' | 'score'>): SubmitRun {
    return { ticks: tick, inputs: this.#inputs, points: score.points };
  }
}
