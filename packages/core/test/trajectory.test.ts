import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BALANCE,
  NO_EFFECTS,
  chargePower,
  createLaunch,
  positionAt,
  resolveStep,
  type Platform,
} from '../src/index.ts';

const platform: Platform = { index: 1, left: 100, right: 200, top: 0, ...NO_EFFECTS };
const current: Platform = { index: 0, left: -300, right: -200, top: 0, ...NO_EFFECTS };
const depth = DEFAULT_BALANCE.nailDepth;

describe('charge', () => {
  it('goes to 100 % in 0.9 s, back to 0 and up again', () => {
    expect(chargePower(0, DEFAULT_BALANCE)).toBe(0);
    expect(chargePower(27, DEFAULT_BALANCE)).toBe(0.5);
    expect(chargePower(54, DEFAULT_BALANCE)).toBe(1);
    expect(chargePower(81, DEFAULT_BALANCE)).toBe(0.5);
    expect(chargePower(108, DEFAULT_BALANCE)).toBe(0);
    expect(chargePower(135, DEFAULT_BALANCE)).toBe(0.5);
  });
});

describe('collisions', () => {
  it('lands inside the platform and exactly on both edges', () => {
    for (const x of [100, 150, 200]) {
      expect(resolveStep({ x, y: -5 }, { x, y: 5 }, current, platform, depth)).toEqual({
        kind: 'landed',
        x,
      });
    }
  });

  it('misses just past the right edge', () => {
    expect(resolveStep({ x: 200.1, y: -5 }, { x: 201, y: 5 }, current, platform, depth).kind).toBe(
      'missed',
    );
  });

  it('comes back to the same platform when the jump is too short', () => {
    const hop = (x: number) => resolveStep({ x, y: -5 }, { x, y: 5 }, current, platform, depth);
    expect(hop(-250)).toEqual({ kind: 'hopped', x: -250 });
    expect(hop(-200)).toEqual({ kind: 'hopped', x: -200 });
    expect(hop(-199.9).kind).toBe('none');
  });

  it('does not land while going up', () => {
    expect(resolveStep({ x: 150, y: 5 }, { x: 150, y: -5 }, current, platform, depth).kind).toBe(
      'none',
    );
  });

  it('nails down to 140 px below the edge, and not a pixel more', () => {
    const hit = (y: number) => resolveStep({ x: 95, y }, { x: 105, y }, current, platform, depth);
    expect(hit(0.5)).toEqual({ kind: 'nailed', y: 0.5 });
    expect(hit(140)).toEqual({ kind: 'nailed', y: 140 });
    expect(hit(140.5).kind).toBe('missed');
  });

  it('tells a landing from a nail when both are crossed in one tick', () => {
    // Crosses the wall above the edge, then the top.
    expect(resolveStep({ x: 99, y: -5 }, { x: 109, y: 5 }, current, platform, depth).kind).toBe(
      'landed',
    );
    // Crosses the height of the top before the wall.
    expect(resolveStep({ x: 91, y: -1 }, { x: 101, y: 9 }, current, platform, depth).kind).toBe(
      'nailed',
    );
  });

  it('detects the wall of a platform that moves towards the character', () => {
    // It does not reach the old position of the wall, but the wall comes 10 px closer.
    const from = { x: 92, y: 20 };
    const to = { x: 95, y: 22 };
    expect(resolveStep(from, to, current, platform, depth).kind).toBe('none');
    expect(resolveStep(from, to, current, platform, depth, 0, -10).kind).toBe('nailed');
  });

  it('measures the landing on the platform, not on the world', () => {
    const step = resolveStep({ x: 180, y: -5 }, { x: 180, y: 5 }, current, platform, depth, 30, 30);
    expect(step).toEqual({ kind: 'landed', x: 150 });
  });
});

describe('wind', () => {
  it('pushes only sideways, to the side of its sign', () => {
    const at = (wind: number) =>
      positionAt(createLaunch({ x: 0, y: 0 }, 0.5, wind, DEFAULT_BALANCE), 60, 2400);
    expect(at(200).x - at(0).x).toBeCloseTo(100);
    expect(at(-200).x - at(0).x).toBeCloseTo(-100);
    expect(at(200).y).toBe(at(0).y);
  });
});
