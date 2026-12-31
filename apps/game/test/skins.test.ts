import { describe, expect, it } from 'vitest';
import { GROUND } from '../src/config/skins/Skin.ts';
import { SKINS, DEFAULT_SKIN } from '../src/config/skins/index.ts';
import { box, ellipse, parsePath } from '../src/view/shapes.ts';

describe('parsePath', () => {
  it('reads lines, with coordinates that go on after the first pair', () => {
    expect(parsePath('M1 2 L3 4 -5 6 H7 V-8 Z')).toEqual([
      [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
        { x: -5, y: 6 },
        { x: 7, y: 6 },
        { x: 7, y: -8 },
      ],
    ]);
  });

  it('starts another path with every M', () => {
    expect(parsePath('M0 0 L1 1 M5 5 L6 6')).toHaveLength(2);
  });

  it('goes through the middle of a curve and ends at its end', () => {
    const [points = []] = parsePath('M0 0 Q10 20 20 0');
    expect(points[4]).toEqual({ x: 10, y: 10 });
    expect(points.at(-1)).toEqual({ x: 20, y: 0 });
  });

  it('rejects an incomplete path', () => {
    expect(() => parsePath('M0 0 Q10 20 20')).toThrow('Incomplete path');
  });
});

describe('shapes', () => {
  it('stay inside their size', () => {
    for (const { paths } of [box(-10, -5, 20, 10, 4, 0), ellipse(0, 0, 10, 5, 0)]) {
      for (const { x, y } of paths.flat()) {
        expect(Math.abs(x)).toBeLessThanOrEqual(10);
        expect(Math.abs(y)).toBeLessThanOrEqual(5);
      }
    }
  });
});

describe('skins', () => {
  it('are the six of the design guide, and Tachu is the main one', () => {
    expect(SKINS.map(({ name }) => name)).toEqual([
      'Tachu',
      'Pico',
      'Lento',
      'Copo',
      'Volta',
      'Kira',
    ]);
    expect(new Set(SKINS.map(({ id }) => id)).size).toBe(SKINS.length);
    expect(DEFAULT_SKIN.id).toBe('tachu');
  });

  it.each(SKINS)('$name fits between the ground and the wall it hangs from', (skin) => {
    const points = skin.body.flatMap(({ paths }) => paths.flat());
    expect(points.length).toBeGreaterThan(0);
    for (const { x, y } of points) {
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
      expect(y).toBeLessThan(GROUND);
      expect(x).toBeLessThan(skin.reach);
    }
    expect(skin.face.scared.length).toBeGreaterThan(0);
    expect(skin.trail.maxLength).toBeGreaterThan(skin.trail.length);
  });
});
