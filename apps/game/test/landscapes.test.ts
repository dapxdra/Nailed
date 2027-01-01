import { DEFAULT_BALANCE, NO_EFFECTS, isPerfect, resolveStep, type Platform } from '@nailed/core';
import { describe, expect, it } from 'vitest';
import { LANDSCAPES, landscapeAt } from '../src/config/landscapes/index.ts';
import { COLORS } from '../src/view/colors.ts';
import { drawPlatform } from '../src/view/PlatformView.ts';
import { createFakeGraphics } from './fakeScene.ts';

const idAt = (passed: number) => landscapeAt(passed, DEFAULT_BALANCE).id;

describe('landscapes', () => {
  it('change with the platforms passed', () => {
    const expected: [number, number, string][] = [
      [0, 10, 'meadow'],
      [11, 25, 'canyon'],
      [26, 40, 'snowyMountain'],
      [41, 60, 'jungle'],
      [61, 80, 'city'],
      // From here they come back in the same order, every 20 platforms.
      [81, 100, 'meadow'],
      [101, 120, 'canyon'],
      [121, 140, 'snowyMountain'],
      [141, 160, 'jungle'],
      [161, 180, 'city'],
      [181, 200, 'meadow'],
    ];
    for (const [from, to, id] of expected) {
      for (let passed = from; passed <= to; passed++) expect(idAt(passed)).toBe(id);
    }
  });

  it('use the colors of the design', () => {
    expect(
      LANDSCAPES.map(({ sky, surface, nailable, hard }) => [sky, surface, nailable, hard]),
    ).toEqual([
      [0x8fd8f2, 0x4fa84a, 0xd9a066, 0x8a5430],
      [0xffd39a, 0xffe2b0, 0xeba063, 0x7a2b2a],
      [0x26336e, 0xffffff, 0xcdebff, 0x5b8fd0],
      [0xa5dcc0, 0x7bd04f, 0xa87b52, 0x4a3527],
      [0x1b1446, 0x6cf5e4, 0xa79bff, 0x4a3bb0],
    ]);
  });
});

describe('scenery', () => {
  const layers = LANDSCAPES.flatMap(({ id, layers: all }) =>
    all.map((layer, i) => ({ layer, name: `${id} ${i}` })),
  );

  it.each(layers)('is drawn once and is not empty: $name', ({ layer }) => {
    const fake = createFakeGraphics();
    layer.draw(fake.graphics, layer.period);
    expect(fake.calls).toBeGreaterThan(0);
  });

  it('has a storm that never flashes twice in the same second', () => {
    const sky = LANDSCAPES.find(({ id }) => id === 'jungle')?.layers[0];
    const starts: number[] = [];
    let wasLit = false;
    for (let frame = 0; frame < 60 * 60; frame++) {
      const fake = createFakeGraphics();
      sky?.animate?.(fake.graphics, frame / 60, sky.period);
      const isLit = fake.calls > 0;
      if (isLit && !wasLit) starts.push(frame / 60);
      wasLit = isLit;
      // Only the bolt: nothing that covers the screen.
      expect(fake.rects).toEqual([]);
    }
    expect(starts.length).toBeGreaterThan(5);
    starts.slice(1).forEach((start, i) => expect(start - (starts[i] ?? 0)).toBeGreaterThan(5));
  });
});

/** Whether the rules nail the pole when it hits the wall at a depth. */
function isNailed(platform: Platform, depth: number): boolean {
  const current: Platform = { index: 0, left: -500, right: -400, top: 0, ...NO_EFFECTS };
  const y = platform.top + depth;
  const from = { x: platform.left - 1, y };
  const to = { x: platform.left + 1, y };
  return resolveStep(from, to, current, platform, DEFAULT_BALANCE.nailDepth).kind === 'nailed';
}

describe('drawn zones', () => {
  const cases = LANDSCAPES.flatMap((landscape) =>
    [70, 111, 180].map((width) => ({ landscape, width, id: landscape.id })),
  );

  it.each(cases)('match the rules: $id, $width px', ({ landscape, width }) => {
    const platform: Platform = { index: 7, left: 300, right: 300 + width, top: 40, ...NO_EFFECTS };
    const { graphics, rects } = createFakeGraphics();
    drawPlatform(graphics, platform, landscape, DEFAULT_BALANCE);

    const hard = rects.find(({ color, width: w }) => color === landscape.hard && w === width);
    const soft = rects.find(({ color, width: w }) => color === landscape.nailable && w === width);
    if (!hard || !soft) throw new Error('A wall is missing');
    const limit = soft.y + soft.height;
    expect(limit).toBe(hard.y);
    // The surface covers the first pixels, and the light material goes down to the limit.
    expect(soft.y).toBeLessThan(16);
    expect(isNailed(platform, limit)).toBe(true);
    expect(isNailed(platform, limit + 0.01)).toBe(false);
    expect(isNailed(platform, 0.01)).toBe(true);

    const mark = rects.find(({ color }) => color === COLORS.pink);
    if (!mark) throw new Error('The center is missing');
    const left = platform.left + mark.x;
    const right = left + mark.width;
    expect(mark.width).toBeCloseTo(width * 0.2);
    expect(isPerfect(left + 0.01, platform, DEFAULT_BALANCE)).toBe(true);
    expect(isPerfect(right - 0.01, platform, DEFAULT_BALANCE)).toBe(true);
    expect(isPerfect(left - 0.01, platform, DEFAULT_BALANCE)).toBe(false);
    expect(isPerfect(right + 0.01, platform, DEFAULT_BALANCE)).toBe(false);
  });
});
