import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BALANCE,
  EFFECT_KINDS,
  NO_EFFECTS,
  Rng,
  chooseEffects,
  isEasyJump,
  movePeriodTicks,
  platformOffset,
  stageAt,
  type EffectKind,
  type Platform,
} from '../src/index.ts';

function kindsAt(passed: number, seed: number): EffectKind[] {
  const effects = chooseEffects(passed, new Rng(seed), DEFAULT_BALANCE);
  const active = {
    wind: effects.wind !== 0,
    ice: effects.icy,
    rain: effects.rain,
    moving: effects.moveRange > 0,
  };
  return EFFECT_KINDS.filter((kind) => active[kind]);
}

const seeds = Array.from({ length: 200 }, (_, seed) => seed);

describe('stages', () => {
  it.each<[number, number, EffectKind[]]>([
    [0, 10, []],
    [11, 25, ['wind']],
    [26, 40, ['ice']],
    [41, 60, ['wind', 'rain']],
    [61, 80, ['moving']],
  ])('from %i to %i platforms passed: %j', (first, last, expected) => {
    for (const passed of [first, last]) {
      for (const seed of seeds) expect(kindsAt(passed, seed)).toEqual(expected);
    }
  });

  it('mixes every combination of one or two effects from 81 on', () => {
    const found = new Set(seeds.map((seed) => kindsAt(81, seed).join('+')));
    // 4 alone and 6 pairs.
    expect(found.size).toBe(10);
    for (const combination of found) {
      expect(combination).not.toBe('');
      expect(combination.split('+').length).toBeLessThanOrEqual(2);
    }
  });

  it('changes of stage at the platforms of the table', () => {
    const starts = Array.from({ length: 200 }, (_, passed) => stageAt(passed, DEFAULT_BALANCE));
    const changes = starts.flatMap(({ index }, passed) =>
      index !== starts[passed - 1]?.index ? [passed] : [],
    );
    expect(changes).toEqual([0, 11, 26, 41, 61, 81]);
  });

  it('makes the first two jumps of each new effect easy', () => {
    const easy = Array.from({ length: 200 }, (_, i) => i).filter((passed) =>
      isEasyJump(passed, DEFAULT_BALANCE),
    );
    expect(easy).toEqual([11, 12, 26, 27, 41, 42, 61, 62]);
  });

  it('keeps the wind within its limits, to both sides', () => {
    const winds = seeds.map((seed) => chooseEffects(20, new Rng(seed), DEFAULT_BALANCE).wind);
    const strengths = winds.map(Math.abs);
    expect(Math.min(...winds)).toBeLessThan(0);
    expect(Math.max(...winds)).toBeGreaterThan(0);
    expect(Math.min(...strengths)).toBeGreaterThanOrEqual(DEFAULT_BALANCE.minWind);
    expect(Math.max(...strengths)).toBeLessThanOrEqual(DEFAULT_BALANCE.maxWind);
  });
});

describe('moving platform', () => {
  it('goes from side to side at a constant speed and repeats', () => {
    const platform: Platform = {
      index: 1,
      left: 0,
      right: 70,
      top: 0,
      ...NO_EFFECTS,
      moveRange: 50,
    };
    const period = movePeriodTicks(platform, DEFAULT_BALANCE);
    expect(period).toBe(200);
    const at = (ticks: number) => platformOffset(platform, ticks, DEFAULT_BALANCE);
    expect([0, 50, 100, 150, 200].map(at)).toEqual([0, 50, 0, -50, 0]);
    for (let i = 0; i < 400; i++) expect(Math.abs(at(i + 1) - at(i))).toBeCloseTo(1);
  });
});
