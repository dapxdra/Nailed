import { setAccessibility } from '../src/config/accessibility.ts';
import { DEFAULT_BALANCE, NO_EFFECTS, isPerfect, resolveStep, type Platform } from '@nailed/core';
import { afterEach, describe, expect, it } from 'vitest';
import { LANDSCAPES, landscapeAt } from '../src/config/landscapes/index.ts';
import { COLORS, mixColors } from '../src/view/colors.ts';
import { CONTRAST_ALPHA } from '../src/view/ShadeView.ts';
import { STILL_TIME } from '../src/view/BackgroundView.ts';
import { drawPlatform, HIGH_CONTRAST_MATERIALS, materialsOf } from '../src/view/PlatformView.ts';
import { createFakeGraphics } from './fakeScene.ts';

afterEach(() => setAccessibility({ reduceMotion: false, highContrast: false }));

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

describe('less motion', () => {
  it('stops the scenery without a bolt or a shooting star', () => {
    const live = LANDSCAPES.flatMap(({ id, layers: all }) =>
      all.flatMap(({ animate, period }) => (animate ? [{ id, animate, period }] : [])),
    );
    const drawn = (id: string, time: number): number[] =>
      live
        .filter((layer) => layer.id === id)
        .map(({ animate, period }) => {
          const fake = createFakeGraphics();
          animate(fake.graphics, time, period);
          return fake.calls;
        });
    expect(drawn('jungle', 0.1)[0]).toBeGreaterThan(0);
    expect(drawn('jungle', STILL_TIME)).toEqual([0]);
    // The star is the only thing that the sky of the city does not always draw.
    const [withStar = 0] = drawn('city', 0.1);
    expect(drawn('city', STILL_TIME)[0]).toBeLessThan(withStar);
  });
});

/** As defined by the WCAG, from 1 to 21. */
function contrast(a: number, b: number): number {
  const [light = 0, dark = 0] = [a, b]
    .map((color) => {
      const [red = 0, green = 0, blue = 0] = [16, 8, 0].map((shift) => {
        const value = ((color >> shift) & 0xff) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    })
    .sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('high contrast', () => {
  it('separates what has to be told apart', () => {
    setAccessibility({ reduceMotion: false, highContrast: true });
    const { surface, nailable, hard } = HIGH_CONTRAST_MATERIALS;
    expect(contrast(nailable, hard)).toBeGreaterThan(7);
    expect(contrast(COLORS.pink, surface)).toBeGreaterThan(4.5);
    for (const { sky, layers } of LANDSCAPES) {
      const fake = createFakeGraphics();
      for (const layer of layers) layer.draw(fake.graphics, layer.period);
      for (const color of new Set([sky, ...fake.rects.map((rect) => rect.color)])) {
        const behind = mixColors(color, COLORS.navy, CONTRAST_ALPHA.normal);
        expect(contrast(nailable, behind)).toBeGreaterThan(4.5);
      }
    }
  });

  it('makes the texts easy to read', () => {
    setAccessibility({ reduceMotion: false, highContrast: true });
    const { white, yellow, navy, navyLight, pink } = COLORS;
    for (const [text, behind] of [
      [white, navy],
      [white, navyLight],
      [yellow, navy],
      [navy, white],
    ] as const) {
      expect(contrast(text, behind)).toBeGreaterThan(7);
    }
    expect(contrast(white, pink)).toBeGreaterThan(4.5);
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
    [70, 111, 180].flatMap((width) =>
      [false, true].map((highContrast) => ({ landscape, width, highContrast, id: landscape.id })),
    ),
  );
  const name = 'match the rules: $id, $width px, high contrast $highContrast';

  it.each(cases)(name, ({ landscape, width, highContrast }) => {
    setAccessibility({ reduceMotion: false, highContrast });
    const platform: Platform = { index: 7, left: 300, right: 300 + width, top: 40, ...NO_EFFECTS };
    const { graphics, rects } = createFakeGraphics();
    drawPlatform(graphics, platform, landscape, DEFAULT_BALANCE);

    const materials = materialsOf(landscape);
    const hard = rects.find(({ color, width: w }) => color === materials.hard && w === width);
    const soft = rects.find(({ color, width: w }) => color === materials.nailable && w === width);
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
