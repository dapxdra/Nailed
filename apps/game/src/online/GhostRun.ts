import { INPUT_ACTIONS, type Challenge } from '@nailed/contracts';
import { Simulation, type InputAction, type SimulationEvent } from '@nailed/core';

/**
 * The run of a friend, played again next to the one of the player.
 *
 * They go platform by platform: both jump from the same one, and the first to arrive waits for the
 * other. This way the ghost is always on the screen, and never shows a platform before its time.
 * The time since they arrived is the same for both, so the moving platforms also match.
 */
export class GhostRun {
  readonly simulation: Simulation;
  /** Where it was one tick before, to interpolate. */
  previousX: number;
  previousY: number;

  readonly #inputs: Challenge['inputs'];
  readonly #ticks: number;
  #nextInput = 0;
  /** Platforms that the player had passed in the last tick. */
  #playerPlatform = 0;
  /** It hangs from the next platform, or fell from there. */
  #isOnWall = false;

  constructor({ seed, inputs, ticks }: Pick<Challenge, 'seed' | 'inputs' | 'ticks'>) {
    this.simulation = new Simulation(seed);
    this.#inputs = inputs;
    this.#ticks = ticks;
    this.previousX = this.simulation.position.x;
    this.previousY = this.simulation.position.y;
  }

  /** False once the player goes further than the friend did. */
  get isVisible(): boolean {
    const { phase, tick, platformsReached } = this.simulation;
    // The friend may have left the run without falling.
    const isOver = tick >= this.#ticks && phase !== 'gameOver';
    return !isOver && platformsReached >= this.#playerPlatform;
  }

  /**
   * Call it after each tick of the player. Returns what happened to the ghost, or nothing if it had
   * to go directly to the platform of the player.
   */
  follow({ platformsReached }: Simulation): readonly SimulationEvent[] | undefined {
    const hasArrived = platformsReached !== this.#playerPlatform;
    this.#playerPlatform = platformsReached;
    if (this.simulation.platformsReached < platformsReached) {
      while (this.simulation.platformsReached < platformsReached && this.#canContinue()) {
        this.#step();
      }
      this.#remember();
      return undefined;
    }
    this.#remember();
    // It was waiting here, so both start now.
    if (hasArrived || this.simulation.platformsReached > platformsReached) return [];
    return this.#canContinue() ? this.#step() : [];
  }

  /**
   * Distance between the platforms of both runs. A moving one stops where each of them landed, and
   * the following ones start from there. `nextLeft` is the next platform of the player.
   */
  offset({ currentPlatform, platformsReached }: Simulation, nextLeft: number): number {
    const own = this.simulation;
    if (own.platformsReached > platformsReached) return nextLeft - own.currentPlatform.left;
    if (this.#isOnWall) return nextLeft - own.nextPlatform.left;
    return currentPlatform.left - own.currentPlatform.left;
  }

  #canContinue(): boolean {
    return this.simulation.phase !== 'gameOver' && this.simulation.tick < this.#ticks;
  }

  #remember(): void {
    this.previousX = this.simulation.position.x;
    this.previousY = this.simulation.position.y;
  }

  #step(): readonly SimulationEvent[] {
    const actions: InputAction[] = [];
    for (;;) {
      const [tick, code] = this.#inputs[this.#nextInput] ?? [];
      if (tick === undefined || code === undefined || tick > this.simulation.tick) break;
      const action = INPUT_ACTIONS[code];
      if (action) actions.push(action);
      this.#nextInput++;
    }
    const platform = this.simulation.platformsReached;
    const events = this.simulation.step(actions);
    if (events.includes('nailed')) this.#isOnWall = true;
    if (this.simulation.platformsReached !== platform) this.#isOnWall = false;
    return events;
  }
}
