import { DEFAULT_BALANCE, NO_EFFECTS, type Platform } from '@nailed/core';
import { describe, expect, it } from 'vitest';
import { frameJump, frameNail, INDICATOR, NAIL_ZOOM } from '../src/view/framing.ts';

const screens = {
  phone: [720, 1280],
  'tall phone': [1080, 2400],
  tablet: [1536, 2048],
  '16:9': [1920, 1080],
  'Steam Deck 16:10': [1280, 800],
  ultrawide: [3440, 1440],
  'small window': [500, 500],
} as const;

describe('camera framing', () => {
  it.each(Object.entries(screens))('shows the whole next platform: %s', (_name, [w, h]) => {
    const { maxGap, maxHeightDifference, minGap } = DEFAULT_BALANCE;
    const current: Platform = { index: 0, left: 0, right: 180, top: 0, ...NO_EFFECTS };
    // The longest view: standing on the left end of the platform.
    const takeoff = { x: current.left, y: current.top };
    for (const gap of [minGap, maxGap]) {
      for (const top of [-maxHeightDifference, 0, maxHeightDifference]) {
        const next: Platform = { index: 1, left: 180 + gap, right: 360 + gap, top, ...NO_EFFECTS };
        const view = frameJump(takeoff.x, current, next, w, h);
        const toScreenX = (x: number) => (x - view.centerX) * view.zoom + w / 2;
        const toScreenY = (y: number) => (y - view.centerY) * view.zoom + h / 2;
        expect(toScreenX(takeoff.x)).toBeGreaterThan(0);
        expect(toScreenX(next.right)).toBeLessThan(w);
        expect(toScreenY(Math.min(0, top) - 300)).toBeGreaterThan(0);
        expect(toScreenY(top + DEFAULT_BALANCE.nailDepth)).toBeLessThan(h);
      }
    }
  });

  const rescues = Object.entries(screens).flatMap(([name, size]) =>
    [NAIL_ZOOM, 1].map((growth) => [name, growth, size] as const),
  );

  it.each(rescues)('shows everything in a rescue: %s, zoom %d', (_name, growth, [w, h]) => {
    const { maxGap, maxHeightDifference, minGap, minPlatformWidth, nailDepth } = DEFAULT_BALANCE;
    const current: Platform = { index: 0, left: 0, right: 180, top: 0, ...NO_EFFECTS };
    for (const gap of [minGap, maxGap]) {
      for (const top of [-maxHeightDifference, 0, maxHeightDifference]) {
        for (const nextWidth of [minPlatformWidth, 180]) {
          const left = 180 + gap;
          const next: Platform = { index: 1, left, right: left + nextWidth, top, ...NO_EFFECTS };
          const nail = { x: left, y: top + nailDepth };
          const jump = frameJump(current.left, current, next, w, h);
          const view = frameNail(jump, nail, next, w, h, growth);
          if (growth === 1) expect(view.zoom).toBeLessThanOrEqual(jump.zoom);
          const toScreenX = (x: number) => (x - view.centerX) * view.zoom + w / 2;
          const toScreenY = (y: number) => (y - view.centerY) * view.zoom + h / 2;
          expect(toScreenX(nail.x - INDICATOR.width / 2)).toBeGreaterThan(0);
          expect(toScreenX(Math.max(next.right, nail.x + INDICATOR.width / 2))).toBeLessThan(w);
          expect(toScreenY(top - INDICATOR.above - 65)).toBeGreaterThan(0);
          // The hanging character, from the pole to the feet.
          expect(toScreenY(nail.y + 100)).toBeLessThan(h);
        }
      }
    }
  });
});
