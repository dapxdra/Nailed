import { Rng, Simulation, type InputAction } from '@nailed/core';
import { describe, expect, it } from 'vitest';
import { FixedStep } from '../src/loop/fixedStep.ts';

const START = 1234.5;

/** Presses and releases at fixed moments, in milliseconds. */
function timeline(): { action: InputAction; time: number }[] {
  const rng = new Rng(9);
  const actions: { action: InputAction; time: number }[] = [];
  let time = START + 100;
  for (let i = 0; i < 40; i++) {
    actions.push({ action: 'press', time });
    time += rng.range(200, 800);
    actions.push({ action: 'release', time });
    time += rng.range(500, 1500);
  }
  return actions;
}

/** Plays the timeline with a frame at each of the given times, and returns every state. */
function play(seed: number, frames: Iterable<number>): string[] {
  const simulation = new Simulation(seed);
  const loop = new FixedStep(START);
  const pending = timeline();
  const trace: string[] = [];
  for (const now of frames) {
    while (pending[0] && pending[0].time <= now) {
      const next = pending.shift();
      if (next) loop.push(next.action, next.time);
    }
    loop.advance(now, (actions) => {
      simulation.step(actions);
      trace.push(`${simulation.phase} ${simulation.position.x} ${simulation.position.y}`);
    });
  }
  return trace;
}

function* framesAt(fps: number, seconds = 20): Generator<number> {
  for (let i = 1; i <= seconds * fps; i++) yield START + (i * 1000) / fps;
}

describe('fixed step', () => {
  // Seeds whose run lasts several jumps with this timeline.
  const seeds = Array.from({ length: 30 }, (_, seed) => seed);

  it('gives the same result at 30, 60, 120 and 144 FPS', () => {
    for (const seed of seeds) {
      const reference = play(seed, framesAt(60));
      expect(reference.some((state) => state.startsWith('gameOver'))).toBe(true);
      for (const fps of [30, 120, 144]) {
        const trace = play(seed, framesAt(fps));
        // The last frame may not reach the last tick.
        const length = Math.min(trace.length, reference.length);
        expect(length).toBeGreaterThan(1190);
        expect(trace.slice(0, length)).toEqual(reference.slice(0, length));
      }
    }
  });

  it('gives the same result with irregular frames', () => {
    function* irregular(): Generator<number> {
      const rng = new Rng(3);
      for (let now = START; now < START + 20_000; now += rng.range(1, 120)) yield now;
    }
    const reference = play(4, framesAt(60));
    const trace = play(4, irregular());
    const length = Math.min(trace.length, reference.length);
    expect(length).toBeGreaterThan(1180);
    expect(trace.slice(0, length)).toEqual(reference.slice(0, length));
  });

  it('does not catch up after a long stall', () => {
    const loop = new FixedStep(0);
    let ticks = 0;
    loop.advance(5000, () => ticks++);
    expect(ticks).toBeLessThanOrEqual(1);
  });

  it('continues after a pause without simulating the paused time', () => {
    const loop = new FixedStep(0);
    const received: InputAction[] = [];
    loop.push('cancel', 10);
    loop.resume(10_000);
    let ticks = 0;
    loop.advance(10_034, (actions) => {
      ticks++;
      received.push(...actions);
    });
    expect(ticks).toBe(2);
    expect(received).toEqual(['cancel']);
  });
});
