import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BALANCE,
  Rng,
  countLandingTicks,
  createFirstPlatform,
  generatePlatform,
} from '../src/index.ts';

function generate(seed: number, count: number) {
  const rng = new Rng(seed);
  const platforms = [createFirstPlatform(DEFAULT_BALANCE)];
  for (let i = 0; i < count; i++) {
    const previous = platforms.at(-1);
    if (previous) platforms.push(generatePlatform(previous, rng, DEFAULT_BALANCE));
  }
  return platforms;
}

describe('generator', () => {
  it('makes thousands of platforms, all reachable from any spot and within the limits', () => {
    let checked = 0;
    let fewestTicks = Infinity;
    for (let seed = 0; seed < 50; seed++) {
      const platforms = generate(seed, 100);
      for (let i = 1; i < platforms.length; i++) {
        const from = platforms[i - 1];
        const to = platforms[i];
        if (!from || !to) throw new Error('missing platform');
        const gap = to.left - from.right;
        const width = to.right - to.left;
        for (let step = 0; step <= 8; step++) {
          const x = from.left + ((from.right - from.left) * step) / 8;
          const ticks = countLandingTicks({ x, y: from.top }, from, to, DEFAULT_BALANCE);
          fewestTicks = Math.min(fewestTicks, ticks);
        }
        if (
          gap < DEFAULT_BALANCE.minGap ||
          gap > DEFAULT_BALANCE.maxGap ||
          Math.abs(to.top - from.top) > DEFAULT_BALANCE.maxHeightDifference ||
          width < DEFAULT_BALANCE.minPlatformWidth ||
          width > DEFAULT_BALANCE.startPlatformWidth
        ) {
          expect.fail(`bad platform ${i} for seed ${seed}: ${JSON.stringify({ from, to })}`);
        }
        checked++;
      }
    }
    expect(checked).toBe(5000);
    expect(fewestTicks).toBeGreaterThanOrEqual(DEFAULT_BALANCE.minLandingTicks);
  });

  it('gives the same platforms for the same seed, and others for another seed', () => {
    expect(generate(7, 20)).toEqual(generate(7, 20));
    expect(generate(7, 20)).not.toEqual(generate(8, 20));
  });

  it('shrinks platforms from the start width to the minimum', () => {
    const widths = generate(3, 60).map((p) => p.right - p.left);
    expect(widths[0]).toBe(180);
    expect(widths.at(-1)).toBe(70);
  });
});
