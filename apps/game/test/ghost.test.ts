import { INPUT_CODES } from '@nailed/contracts';
import { Simulation, type InputAction } from '@nailed/core';
import { describe, expect, it } from 'vitest';
import { playBot, ticksFor, type BotOptions } from '../../../packages/core/test/bot.ts';
import { GhostRun } from '../src/online/GhostRun.ts';

function record(options: Partial<BotOptions> & { seed: number; maxPlatforms: number }) {
  const { inputs, simulation } = playBot({ nailChance: 0, mistakeChance: 0, ...options });
  return {
    seed: options.seed,
    ticks: simulation.tick,
    inputs: inputs.map(({ tick, action }): [number, number] => [tick, INPUT_CODES[action]]),
  };
}

/** Plays with the ghost. The player waits a different time on each platform. */
function race(
  ghost: GhostRun,
  seed: number,
  platforms: number,
  wait: (platform: number) => number,
  onTick: (player: Simulation, skipped: boolean) => void = () => undefined,
): Simulation {
  const player = new Simulation(seed);
  let since = 0;
  let release = 0;
  while (player.phase !== 'gameOver' && player.tick < 60_000) {
    const actions: InputAction[] = [];
    if (player.phase === 'idle' && ++since > wait(player.platformsReached)) {
      const kind = player.platformsReached >= platforms ? 'missed' : 'landed';
      const options = ticksFor(player, kind);
      release = options[options.length >> 1] ?? 0;
      since = 0;
      actions.push('press');
    } else if (player.phase === 'charging' && player.phaseTicks === release) {
      actions.push('release');
    }
    player.step(actions);
    onTick(player, ghost.follow(player) === undefined);
  }
  return player;
}

describe('GhostRun', () => {
  const recorded = record({ seed: 5, maxPlatforms: 90, nailChance: 0.25 });

  it.each([
    ['fast', () => 0],
    ['slow', () => 200],
    ['irregular', (platform: number) => (platform * 37) % 150],
  ])('never goes ahead of the next platform with a %s player', (_name, wait) => {
    const ghost = new GhostRun(recorded);
    race(ghost, 5, 88, wait, (player) => {
      const ahead = ghost.simulation.platformsReached - player.platformsReached;
      expect(ahead === 0 || ahead === 1).toBe(true);
      expect(ghost.isVisible).toBe(true);
    });
    expect(ghost.simulation.platformsReached).toBeGreaterThanOrEqual(88);
  });

  it('stands on the platforms of the player, also on the moving ones', () => {
    const ghost = new GhostRun(recorded);
    let moving = 0;
    race(
      ghost,
      5,
      88,
      (platform) => (platform * 53) % 120,
      (player) => {
        const { phase, position, platformsReached, currentPlatform } = ghost.simulation;
        const nextLeft = player.nextPlatform.left + player.nextPlatformOffset;
        const isAhead = platformsReached > player.platformsReached;
        const left = isAhead ? nextLeft : player.currentPlatform.left;
        const platform = isAhead ? player.nextPlatform : player.currentPlatform;
        if (isAhead && platform.moveRange > 0) moving++;
        if (phase !== 'landed' && phase !== 'idle' && phase !== 'charging') return;
        const x = position.x + ghost.offset(player, nextLeft);
        expect(position.y).toBe(platform.top);
        expect(x).toBeGreaterThanOrEqual(left - 0.001);
        expect(x).toBeLessThanOrEqual(left + platform.right - platform.left + 0.001);
        expect(currentPlatform.index).toBe(platform.index);
      },
    );
    expect(moving).toBeGreaterThan(0);
  });

  it('sees the moving platforms at the same moment as in the original run', () => {
    const ghost = new GhostRun(recorded);
    let compared = 0;
    race(
      ghost,
      5,
      88,
      () => 90,
      (player) => {
        if (ghost.simulation.platformsReached !== player.platformsReached) return;
        const { phase, nextPlatform, nextPlatformOffset } = ghost.simulation;
        // Until it lands and stops the platform.
        if (nextPlatform.moveRange === 0 || !['idle', 'charging', 'flying'].includes(phase)) return;
        if (player.phase === 'nailed' || player.nextPlatform.moveRange === 0) return;
        expect(nextPlatformOffset).toBeCloseTo(player.nextPlatformOffset);
        compared++;
      },
    );
    expect(compared).toBeGreaterThan(0);
  });

  it('disappears when the player goes further than the friend', () => {
    const ghost = new GhostRun(record({ seed: 5, maxPlatforms: 3 }));
    let visible = -1;
    race(
      ghost,
      5,
      8,
      () => 40,
      ({ platformsReached }) => {
        if (ghost.isVisible) visible = platformsReached;
      },
    );
    expect(visible).toBe(3);
    expect(ghost.simulation.phase).toBe('gameOver');
  });

  it('ends where the friend left the run without falling', () => {
    const whole = record({ seed: 5, maxPlatforms: 6 });
    const ticks = (whole.inputs[8]?.[0] ?? 0) + 5;
    const ghost = new GhostRun({ ...whole, ticks });
    race(ghost, 5, 8, () => 0);
    expect(ghost.simulation.tick).toBeLessThanOrEqual(ticks);
    expect(ghost.isVisible).toBe(false);
  });

  it('does not change with the run of the player', () => {
    const ghost = new GhostRun(recorded);
    const alone = race(new GhostRun(record({ seed: 5, maxPlatforms: 1 })), 5, 20, () => 7);
    const together = race(ghost, 5, 20, () => 7);
    expect(together.tick).toBe(alone.tick);
    expect(together.score).toEqual(alone.score);
  });
});
