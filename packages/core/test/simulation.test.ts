import { describe, expect, it } from 'vitest';
import { DEFAULT_BALANCE, Simulation, type Phase, type SimulationEvent } from '../src/index.ts';
import { playBot, ticksFor } from './bot.ts';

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

function jump(
  simulation: Simulation,
  outcome: 'landed' | 'nailed' | 'missed' | 'hopped',
  pick = 0.5,
): void {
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
    jump(simulation, 'landed');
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

  it('falls when time runs out: 2 s after the impact pause', () => {
    const simulation = new Simulation(5);
    nail(simulation);
    const impactTicks = simulation.nail?.impactTicks ?? 0;
    const start = simulation.tick;
    expect(stepUntil(simulation, 'falling')).toEqual(['rescueFailed', 'fell']);
    expect(simulation.tick - start).toBe(impactTicks + 120);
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

  it('has 0.3 s less for each rescue in a row, down to 0.8 s, and a landing restores it', () => {
    const simulation = new Simulation(5);
    const windows: number[] = [];
    for (let i = 0; i < 5; i++) {
      nail(simulation);
      windows.push(simulation.nail?.windowTicks ?? 0);
      waitForMarker(simulation, true);
      simulation.step(['press']);
      stepUntil(simulation, 'landed');
    }
    expect(windows).toEqual([120, 102, 84, 66, 48]);
    jump(simulation, 'landed');
    stepUntil(simulation, 'landed');
    nail(simulation);
    expect(simulation.nail?.windowTicks).toBe(120);
  });

  it('does not restore the rescue time by hopping on the same platform', () => {
    const simulation = new Simulation(5);
    rescue(simulation);
    jump(simulation, 'hopped', 0);
    stepUntil(simulation, 'landed');
    expect(simulation.consecutiveRescues).toBe(1);
  });

  it('always reaches the whole green zone within the shortest window', () => {
    const { greenZoneMaxStart, greenZoneSize, markerPeriodSeconds, minRescueSeconds } =
      DEFAULT_BALANCE;
    const end = greenZoneMaxStart + greenZoneSize;
    expect(end).toBeLessThanOrEqual(1);
    expect((end * markerPeriodSeconds) / 2).toBeLessThan(minRescueSeconds);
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
