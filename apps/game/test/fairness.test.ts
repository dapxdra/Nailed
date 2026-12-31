import { DEFAULT_BALANCE, Simulation, type InputAction } from '@nailed/core';
import { describe, expect, it, vi } from 'vitest';
import { playBot } from '../../../packages/core/test/bot.ts';
import { TraceHash } from '../../../packages/core/test/traceHash.ts';
import { landscapeAt } from '../src/config/landscapes/index.ts';
import type { Skin } from '../src/config/skins/Skin.ts';
import { SKINS } from '../src/config/skins/index.ts';
import { WorldView } from '../src/view/WorldView.ts';
import { createFakeScene } from './fakeScene.ts';

// Phaser needs a browser to load, and the views only use these two parts of it.
vi.mock('phaser', () => ({
  default: {
    Math: {
      Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)),
      Vector2: class {
        x = 0;
        y = 0;
        set(x: number, y: number) {
          this.x = x;
          this.y = y;
        }
      },
    },
  },
}));

// Runs through every stage, with nails, perfects and a fall at the end.
const START_PLATFORMS = [0, 9, 24, 39, 59, 79, 99];
const runs = START_PLATFORMS.map((startPlatform, seed) => ({
  seed,
  options: { startPlatform },
  ...playBot({
    seed,
    nailChance: 0.3,
    mistakeChance: 0,
    perfectChance: 0.4,
    maxPlatforms: 12,
    simulation: { startPlatform },
  }),
}));

/** Plays a recorded run drawing every frame, as the game does. */
function play(run: (typeof runs)[number], skin: Skin) {
  const { scene, layer, drawn } = createFakeScene();
  const simulation = new Simulation(run.seed, DEFAULT_BALANCE, run.options);
  const view = new WorldView(scene, layer, DEFAULT_BALANCE, skin);
  view.reset();
  const hash = new TraceHash();
  const landscapes: string[] = [];
  let next = 0;
  while (simulation.phase !== 'gameOver') {
    const actions: InputAction[] = [];
    while (run.inputs[next]?.tick === simulation.tick) {
      const input = run.inputs[next++];
      if (input) actions.push(input.action);
    }
    for (const event of simulation.step(actions)) view.onEvent(event, simulation);
    const { x, y } = simulation.position;
    view.draw(simulation, x, y, simulation.nextPlatform.left, 1 / 60);
    hash.add(simulation);
    const { id } = landscapeAt(simulation.currentPlatform.index, DEFAULT_BALANCE);
    const { wind, icy, rain, moveRange } = simulation.nextPlatform;
    const conditions = `${id} ${wind} ${icy} ${rain} ${moveRange}`;
    if (landscapes.at(-1) !== conditions) landscapes.push(conditions);
  }
  const { platformsReached, rescues, score, tick } = simulation;
  return {
    result: { hash: hash.value, platformsReached, rescues, score, tick, landscapes },
    drawn: drawn.calls,
  };
}

describe('fair competition', () => {
  it('covers rescues and every stage', () => {
    expect(runs.every(({ simulation }) => simulation.platformsReached === 12)).toBe(true);
    expect(runs.some(({ simulation }) => simulation.rescues > 0)).toBe(true);
  });

  it.each(runs)('gives the same run with the six skins: seed $seed', (run) => {
    const [reference, ...others] = SKINS.map((skin) => play(run, skin));
    expect(reference?.drawn).toBeGreaterThan(1000);
    expect(reference?.result.score).toEqual(run.simulation.score);
    for (const { result } of others) expect(result).toEqual(reference?.result);
  });
});
