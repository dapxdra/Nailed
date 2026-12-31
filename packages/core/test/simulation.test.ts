import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BALANCE,
  Simulation,
  type EffectKind,
  type Phase,
  type SimulationEvent,
  rescueWindowSeconds,
} from '../src/index.ts';
import { playBot, ticksFor, type Outcome } from './bot.ts';

function stepUntil(simulation: Simulation, phase: Phase, limit = 600): SimulationEvent[] {
  const events: SimulationEvent[] = [];
  while (simulation.phase !== phase) {
    if (simulation.tick > 100_000 || limit-- <= 0) {
      throw new Error(`never reached ${phase}, stuck in ${simulation.phase}`);
    }
    events.push(...simulation.step());
  }
  return events;
}

function jump(simulation: Simulation, outcome: Outcome, pick = 0.5): void {
  stepUntil(simulation, 'idle');
  const candidates = ticksFor(simulation, outcome);
  const ticks = candidates[Math.floor((candidates.length - 1) * pick)];
  if (ticks === undefined) throw new Error(`no power gives ${outcome}`);
  simulation.step(['press']);
  // The press tick already counts as the first tick of charge.
  for (let i = 1; i < ticks; i++) simulation.step();
  simulation.step(['release']);
}

function nail(simulation: Simulation): void {
  jump(simulation, 'nailed');
  stepUntil(simulation, 'nailed');
}

function waitForMarker(simulation: Simulation, green: boolean): void {
  const zone = simulation.nail;
  if (!zone) throw new Error('not nailed');
  for (;;) {
    const inside = simulation.marker >= zone.greenStart && simulation.marker <= zone.greenEnd;
    if (simulation.phaseTicks >= zone.impactTicks && inside === green) return;
    simulation.step();
    if (simulation.phase !== 'nailed') throw new Error('rescue window ended');
  }
}

function rescue(simulation: Simulation): void {
  nail(simulation);
  waitForMarker(simulation, true);
  simulation.step(['press']);
  stepUntil(simulation, 'landed');
}

describe('simulation', () => {
  it('lands and jumps again from the exact same spot', () => {
    const simulation = new Simulation(1);
    const target = simulation.nextPlatform;
    jump(simulation, 'landed', 0);
    expect(simulation.phase).toBe('flying');
    expect(stepUntil(simulation, 'landed')).toEqual(['landed']);
    expect(simulation.platformsReached).toBe(1);
    expect(simulation.currentPlatform).toEqual(target);
    expect(simulation.position.y).toBe(target.top);
    const spot = simulation.position;
    stepUntil(simulation, 'idle');
    expect(simulation.position).toEqual(spot);
    expect(simulation.takeoff).toEqual(spot);
  });

  it('stays on the same platform after a jump that is too short, without progress', () => {
    const simulation = new Simulation(1);
    const { currentPlatform, nextPlatform, position } = simulation;
    simulation.step(['press', 'release']);
    expect(stepUntil(simulation, 'landed')).toEqual(['hopped']);
    expect(simulation.platformsReached).toBe(0);
    expect(simulation.currentPlatform).toBe(currentPlatform);
    expect(simulation.nextPlatform).toBe(nextPlatform);
    expect(simulation.position.x).toBeGreaterThan(position.x);
  });

  it('falls when going past the platform, and ends within a second', () => {
    const simulation = new Simulation(1);
    jump(simulation, 'missed', 1);
    expect(stepUntil(simulation, 'falling')).toEqual(['fell']);
    const start = simulation.tick;
    expect(stepUntil(simulation, 'gameOver')).toEqual(['gameOver']);
    expect(simulation.tick - start).toBeLessThan(60);
  });

  it('falls when the jump is too short, without going through the wall', () => {
    const simulation = new Simulation(1);
    const wall = simulation.nextPlatform.left;
    jump(simulation, 'missed', 0);
    while (simulation.phase !== 'gameOver') {
      expect(simulation.position.x).toBeLessThanOrEqual(wall);
      simulation.step();
    }
  });

  it('does nothing after game over', () => {
    const simulation = new Simulation(1);
    jump(simulation, 'missed');
    stepUntil(simulation, 'gameOver');
    const { tick } = simulation;
    expect(simulation.step(['press'])).toEqual([]);
    expect(simulation.tick).toBe(tick);
  });

  it('ignores the button during the flight', () => {
    const plain = new Simulation(1);
    const noisy = new Simulation(1);
    jump(plain, 'landed');
    jump(noisy, 'landed');
    while (plain.phase === 'flying') {
      plain.step();
      noisy.step(['press', 'release']);
      expect(noisy.position).toEqual(plain.position);
    }
    expect(noisy.phase).toBe('landed');
  });

  it('starts charging after the landing when pressed right before it ends', () => {
    const simulation = new Simulation(1);
    jump(simulation, 'landed', 0);
    stepUntil(simulation, 'landed');
    simulation.step(['press']);
    expect(stepUntil(simulation, 'charging')).toEqual(['chargeStarted']);
    expect(simulation.power).toBe(0);
  });

  it('does not charge with a press that came from the flight', () => {
    const simulation = new Simulation(1);
    jump(simulation, 'landed');
    simulation.step(['press']);
    stepUntil(simulation, 'idle');
    for (let i = 0; i < 30; i++) simulation.step();
    expect(simulation.phase).toBe('idle');
  });

  it('cancels the charge without jumping', () => {
    const simulation = new Simulation(1);
    simulation.step(['press']);
    for (let i = 0; i < 20; i++) simulation.step();
    expect(simulation.step(['cancel'])).toEqual(['chargeCancelled']);
    simulation.step(['release']);
    expect(simulation.phase).toBe('idle');
  });
});

describe('nailed', () => {
  it('gets nailed on the wall and slips', () => {
    const simulation = new Simulation(5);
    nail(simulation);
    const { y } = simulation.position;
    expect(simulation.position.x).toBe(simulation.nextPlatform.left);
    for (let i = 0; i < 30; i++) simulation.step();
    expect(simulation.position.y).toBeGreaterThan(y);
  });

  it('is rescued by a press in the green zone', () => {
    const simulation = new Simulation(5);
    const target = simulation.nextPlatform;
    rescue(simulation);
    expect(simulation.rescues).toBe(1);
    expect(simulation.platformsReached).toBe(1);
    expect(simulation.currentPlatform).toEqual(target);
    expect(simulation.position.x).toBeGreaterThan(target.left);
  });

  it('has only one attempt: a press outside the green zone falls', () => {
    const simulation = new Simulation(5);
    nail(simulation);
    waitForMarker(simulation, false);
    expect(simulation.step(['press'])).toEqual(['rescueFailed', 'fell']);
    expect(simulation.phase).toBe('falling');
  });

  it('falls when time runs out: 1.5 s after the impact pause', () => {
    const simulation = new Simulation(5);
    nail(simulation);
    const impactTicks = simulation.nail?.impactTicks ?? 0;
    const start = simulation.tick;
    expect(stepUntil(simulation, 'falling')).toEqual(['rescueFailed', 'fell']);
    expect(simulation.tick - start).toBe(impactTicks + 90);
  });

  it('ignores a press held since before, and presses during the impact pause', () => {
    const simulation = new Simulation(5);
    jump(simulation, 'nailed');
    simulation.step(['press']);
    stepUntil(simulation, 'nailed');
    simulation.step(['release', 'press']);
    waitForMarker(simulation, true);
    simulation.step();
    expect(simulation.phase).toBe('nailed');
  });

  it('has 0.3 s less for each rescue in a row, down to 0.6 s, and a landing restores it', () => {
    const simulation = new Simulation(5);
    const windows: number[] = [];
    for (let i = 0; i < 5; i++) {
      nail(simulation);
      windows.push(simulation.nail?.windowTicks ?? 0);
      waitForMarker(simulation, true);
      simulation.step(['press']);
      stepUntil(simulation, 'landed');
    }
    expect(windows).toEqual([90, 72, 54, 36, 36]);
    jump(simulation, 'landed');
    stepUntil(simulation, 'landed');
    nail(simulation);
    expect(simulation.nail?.windowTicks).toBe(90);
  });

  it('does not restore the rescue time by hopping on the same platform', () => {
    const simulation = new Simulation(5);
    rescue(simulation);
    jump(simulation, 'hopped', 0);
    stepUntil(simulation, 'landed');
    expect(simulation.consecutiveRescues).toBe(1);
  });

  it('always reaches the whole green zone within the shortest window, even in the rain', () => {
    const { greenZoneMaxStart, greenZoneSize, markerPeriodSeconds } = DEFAULT_BALANCE;
    const end = greenZoneMaxStart + greenZoneSize;
    expect(end).toBeLessThanOrEqual(1);
    expect((end * markerPeriodSeconds) / 2).toBeLessThan(
      rescueWindowSeconds(100, true, DEFAULT_BALANCE),
    );
  });

  it('does not change the platforms of a seed when rescues happen', () => {
    const rescued = new Simulation(5);
    const landed = new Simulation(5);
    rescue(rescued);
    jump(landed, 'landed');
    stepUntil(landed, 'landed');
    expect(rescued.nextPlatform).toEqual(landed.nextPlatform);
  });
});

describe('long runs', () => {
  it('can be played for 100 platforms', () => {
    const { simulation } = playBot({
      seed: 77,
      nailChance: 0.3,
      mistakeChance: 0,
      maxPlatforms: 100,
    });
    expect(simulation.platformsReached).toBe(100);
    expect(simulation.rescues).toBeGreaterThan(5);
  });
});

/** A run in which every platform has the given effects. */
function withEffects(...forcedEffects: EffectKind[]): Simulation {
  return new Simulation(5, DEFAULT_BALANCE, { forcedEffects });
}

describe('score', () => {
  it('adds points for landings, perfects and rescues, and keeps the statistics', () => {
    const simulation = new Simulation(5);
    for (let i = 0; i < 3; i++) {
      jump(simulation, 'perfect');
      expect(stepUntil(simulation, 'landed')).toEqual(['perfect']);
    }
    expect(simulation.score).toEqual({ points: 6, multiplier: 2, streak: 3, bestStreak: 3 });
    jump(simulation, 'perfect');
    stepUntil(simulation, 'landed');
    expect(simulation.score.points).toBe(10);
    rescue(simulation);
    expect(simulation.score).toEqual({ points: 11, multiplier: 2, streak: 0, bestStreak: 4 });
    jump(simulation, 'landed', 0);
    stepUntil(simulation, 'landed');
    expect(simulation.score).toEqual({ points: 12, multiplier: 1, streak: 0, bestStreak: 4 });
    expect(simulation.platformsReached).toBe(6);
    expect(simulation.rescues).toBe(1);
  });
});

describe('ice', () => {
  it('slides forward after landing, and jumps from where it stops', () => {
    const simulation = withEffects('ice');
    jump(simulation, 'landed', 0);
    stepUntil(simulation, 'landed');
    const { x } = simulation.position;
    stepUntil(simulation, 'idle');
    expect(simulation.position.x).toBeCloseTo(x + DEFAULT_BALANCE.iceSlideDistance);
    expect(simulation.takeoff).toEqual(simulation.position);
  });

  it('falls when landing too close to the edge, but keeps the points', () => {
    const simulation = withEffects('ice');
    jump(simulation, 'slipped');
    stepUntil(simulation, 'landed');
    expect(stepUntil(simulation, 'falling')).toEqual(['slipped', 'fell']);
    expect(simulation.score.points).toBe(1);
    expect(simulation.platformsReached).toBe(1);
    stepUntil(simulation, 'gameOver');
  });

  it('never makes a perfect landing or a rescue fall, not even on the narrowest platform', () => {
    const { iceSlideDistance, minPlatformWidth, perfectZoneFraction, rescueLandingInset } =
      DEFAULT_BALANCE;
    expect((minPlatformWidth * (1 + perfectZoneFraction)) / 2 + iceSlideDistance).toBeLessThan(
      minPlatformWidth,
    );
    expect(rescueLandingInset + iceSlideDistance).toBeLessThan(minPlatformWidth);
  });
});

describe('rain', () => {
  it('takes 25 % off the rescue time, after applying the minimum', () => {
    const simulation = withEffects('rain');
    const windows: number[] = [];
    for (let i = 0; i < 6; i++) {
      nail(simulation);
      windows.push(simulation.nail?.windowTicks ?? 0);
      waitForMarker(simulation, true);
      simulation.step(['press']);
      stepUntil(simulation, 'landed');
    }
    expect(windows).toEqual([68, 54, 41, 27, 27, 27]);
  });
});

describe('moving platforms', () => {
  it('stops when landing on it, and when getting nailed', () => {
    for (const outcome of ['landed', 'nailed'] as const) {
      const simulation = withEffects('moving');
      for (let i = 0; i < 25; i++) simulation.step();
      expect(simulation.nextPlatformOffset).not.toBe(0);
      jump(simulation, outcome);
      stepUntil(simulation, outcome);
      const platform = outcome === 'landed' ? simulation.currentPlatform : simulation.nextPlatform;
      expect(platform.moveRange).toBe(0);
      if (outcome === 'nailed') {
        for (let i = 0; i < 30; i++) simulation.step();
        expect(simulation.nextPlatform).toEqual(platform);
      } else {
        expect(simulation.position.x).toBeGreaterThanOrEqual(platform.left);
        expect(simulation.position.x).toBeLessThanOrEqual(platform.right);
      }
    }
  });

  it('gives the same course no matter where they stop', () => {
    const course = (wait: number) => {
      const simulation = new Simulation(8, DEFAULT_BALANCE, { startPlatform: 61 });
      const jumps: unknown[] = [];
      let stops = 0;
      for (let i = 0; i < 30; i++) {
        const { currentPlatform: from, nextPlatform: to } = simulation;
        jumps.push({
          ...to,
          left: to.left - from.right,
          right: to.right - from.right,
          top: to.top - from.top,
        });
        stepUntil(simulation, 'idle');
        for (let t = 0; t < wait; t++) simulation.step();
        jump(simulation, 'landed');
        stepUntil(simulation, 'landed');
        stops += simulation.currentPlatform.left;
      }
      return { jumps, stops };
    };
    const quick = course(0);
    const slow = course(47);
    expect(quick.jumps).toEqual(slow.jumps);
    expect(quick.stops).not.toBe(slow.stops);
  });
});

describe('wind', () => {
  it('does not change until landing, not even when hopping', () => {
    const simulation = new Simulation(5, DEFAULT_BALANCE, { startPlatform: 15 });
    const { wind } = simulation.nextPlatform;
    expect(wind).not.toBe(0);
    jump(simulation, 'hopped', 0);
    stepUntil(simulation, 'idle');
    expect(simulation.nextPlatform.wind).toBe(wind);
  });
});
