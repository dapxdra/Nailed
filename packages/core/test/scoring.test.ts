import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BALANCE,
  INITIAL_SCORE,
  NO_EFFECTS,
  applyLanding,
  isPerfect,
  type LandingKind,
  type Platform,
} from '../src/index.ts';

function play(...landings: LandingKind[]) {
  return landings.reduce(
    (score, kind) => applyLanding(score, kind, DEFAULT_BALANCE),
    INITIAL_SCORE,
  );
}

const perfects = (count: number) => Array.from({ length: count }, () => 'perfect' as const);

describe('score', () => {
  it('gives 1 point for a normal landing', () => {
    expect(play('landed', 'landed').points).toBe(2);
  });

  it('raises the multiplier every 3 perfects, from the next jump', () => {
    expect(play(...perfects(3))).toMatchObject({ points: 6, multiplier: 2 });
    expect(play(...perfects(4)).points).toBe(6 + 4);
    expect(play(...perfects(6))).toMatchObject({ points: 6 + 12, multiplier: 3 });
  });

  it('stops at x5', () => {
    expect(play(...perfects(12)).multiplier).toBe(5);
    expect(play(...perfects(30)).multiplier).toBe(5);
    // 3 at each of x1 to x4, and 18 at x5.
    expect(play(...perfects(30)).points).toBe(2 * (3 + 6 + 9 + 12 + 90));
  });

  it('goes back to x1 with a normal landing', () => {
    expect(play(...perfects(3), 'landed')).toMatchObject({ multiplier: 1, streak: 0, points: 7 });
  });

  it('keeps the multiplier but not the count with a rescue or a hop', () => {
    expect(play(...perfects(5), 'rescued')).toMatchObject({ multiplier: 2, streak: 0 });
    expect(play(...perfects(5), 'hopped')).toMatchObject({ multiplier: 2, streak: 0 });
    expect(play(...perfects(5), 'rescued').points - play(...perfects(5)).points).toBe(1);
    expect(play(...perfects(5), 'hopped').points).toBe(play(...perfects(5)).points);
    // It takes 3 new ones to raise it again.
    expect(play(...perfects(5), 'rescued', ...perfects(2)).multiplier).toBe(2);
    expect(play(...perfects(5), 'rescued', ...perfects(3)).multiplier).toBe(3);
  });

  it('remembers the best streak', () => {
    expect(play(...perfects(4), 'landed', ...perfects(2)).bestStreak).toBe(4);
  });
});

describe('perfect zone', () => {
  const platform = (width: number): Platform => ({
    index: 1,
    left: 0,
    right: width,
    top: 0,
    ...NO_EFFECTS,
  });

  it('is the central 20 %', () => {
    expect(isPerfect(90 - 18, platform(180), DEFAULT_BALANCE)).toBe(true);
    expect(isPerfect(90 + 18, platform(180), DEFAULT_BALANCE)).toBe(true);
    expect(isPerfect(90 + 18.1, platform(180), DEFAULT_BALANCE)).toBe(false);
  });

  it('is still the 20 % on the narrowest platform', () => {
    expect(isPerfect(35 + 7, platform(70), DEFAULT_BALANCE)).toBe(true);
    expect(isPerfect(35 + 7.1, platform(70), DEFAULT_BALANCE)).toBe(false);
  });
});
