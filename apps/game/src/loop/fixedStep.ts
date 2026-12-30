import { TICKS_PER_SECOND, type InputAction } from '@nailed/core';

const TICK_MS = 1000 / TICKS_PER_SECOND;
/** After a longer stall the game continues where it was, instead of catching up. */
const MAX_CATCH_UP_MS = 250;

interface TimedAction {
  readonly action: InputAction;
  readonly time: number;
}

/**
 * Runs the simulation at 60 ticks per second, whatever the frame rate. Each action goes to
 * the tick in which it really happened, so a slow screen does not change the power of a jump.
 */
export class FixedStep {
  #origin: number;
  #ticks = 0;
  #queue: TimedAction[] = [];

  constructor(now: number) {
    this.#origin = now;
  }

  /** Continues from now, without the time that passed meanwhile. */
  resume(now: number): void {
    this.#origin = now;
    this.#ticks = 0;
  }

  clearActions(): void {
    this.#queue = [];
  }

  push(action: InputAction, time: number): void {
    this.#queue.push({ action, time });
  }

  /** Runs the pending ticks and returns how far the next one is, from 0 to 1, to interpolate. */
  advance(now: number, tick: (actions: readonly InputAction[]) => void): number {
    if (now - this.#timeOf(this.#ticks) > MAX_CATCH_UP_MS) this.resume(now - TICK_MS);
    while (this.#timeOf(this.#ticks + 1) <= now) {
      this.#ticks++;
      tick(this.#takeActionsUntil(this.#timeOf(this.#ticks)));
    }
    return Math.min(1, Math.max(0, (now - this.#timeOf(this.#ticks)) / TICK_MS));
  }

  /** Multiplies instead of adding up, so rounding errors do not depend on the frame rate. */
  #timeOf(ticks: number): number {
    return this.#origin + ticks * TICK_MS;
  }

  #takeActionsUntil(time: number): readonly InputAction[] {
    let count = 0;
    while (count < this.#queue.length && (this.#queue[count]?.time ?? 0) <= time) count++;
    return this.#queue.splice(0, count).map((item) => item.action);
  }
}
