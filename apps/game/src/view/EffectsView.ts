import type { Balance, Platform } from '@nailed/core';
import type Phaser from 'phaser';
import { COLORS } from './colors.ts';

const WIND_STREAKS = 36;
const RAIN_DROPS = 80;

interface Particle {
  /** Fractions of the screen. */
  x: number;
  y: number;
  /** Variation of speed and size. */
  readonly factor: number;
}

function createParticles(count: number): Particle[] {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    factor: 0.6 + Math.random() * 0.6,
  }));
}

/** Position inside the screen, coming back on the other side. */
function wrap(value: number): number {
  return value - Math.floor(value);
}

/** Wind and rain over the whole screen. Only decoration: it does not affect the game. */
export class EffectsView {
  readonly #graphics: Phaser.GameObjects.Graphics;
  readonly #streaks = createParticles(WIND_STREAKS);
  readonly #drops = createParticles(RAIN_DROPS);
  /** Shown strengths, from -1 to 1 and from 0 to 1. They follow the real ones smoothly. */
  #wind = 0;
  #rain = 0;

  constructor(graphics: Phaser.GameObjects.Graphics) {
    this.#graphics = graphics;
  }

  reset(): void {
    this.#wind = 0;
    this.#rain = 0;
  }

  draw(
    next: Platform,
    balance: Balance,
    width: number,
    height: number,
    scale: number,
    deltaSeconds: number,
  ): void {
    const amount = 1 - Math.exp(-7 * deltaSeconds);
    this.#wind += (next.wind / Math.max(1, balance.maxWind) - this.#wind) * amount;
    this.#rain += ((next.rain ? 1 : 0) - this.#rain) * amount;
    this.#graphics.clear();
    this.#drawRain(width, height, scale, deltaSeconds);
    this.#drawWind(width, height, scale, deltaSeconds);
  }

  #drawWind(width: number, height: number, scale: number, deltaSeconds: number): void {
    const strength = Math.min(1, Math.abs(this.#wind));
    if (strength < 0.03) return;
    const g = this.#graphics;
    g.lineStyle(3 * scale, COLORS.white, 0.15 + 0.25 * strength);
    // The stronger the wind, the faster, longer and more numerous.
    const count = Math.ceil(WIND_STREAKS * (0.35 + 0.65 * strength));
    for (let i = 0; i < count; i++) {
      const streak = this.#streaks[i];
      if (!streak) continue;
      streak.x = wrap(
        streak.x + ((this.#wind * 1100 * scale) / width) * streak.factor * deltaSeconds,
      );
      const length = (30 + 130 * strength) * streak.factor * scale;
      const x = streak.x * (width + length) - length;
      const y = streak.y * height;
      g.lineBetween(x, y, x + length, y);
    }
  }

  #drawRain(width: number, height: number, scale: number, deltaSeconds: number): void {
    if (this.#rain < 0.03) return;
    const g = this.#graphics;
    g.lineStyle(3 * scale, COLORS.rain, 0.5 * this.#rain);
    for (const drop of this.#drops) {
      const slant = this.#wind * 0.5;
      const speed = 1500 * scale * drop.factor * deltaSeconds;
      drop.y = wrap(drop.y + speed / height);
      drop.x = wrap(drop.x + (speed * slant) / width);
      const length = 34 * drop.factor * scale;
      const x = drop.x * width;
      const y = drop.y * (height + length) - length;
      g.lineBetween(x, y, x + length * slant, y + length);
    }
  }
}

/** White cap with icicles, so ice is recognizable by its shape. */
export function drawIce(
  g: Phaser.GameObjects.Graphics,
  left: number,
  width: number,
  top: number,
): void {
  g.fillStyle(COLORS.ice).fillRect(left - 3, top, width + 6, 14);
  const count = Math.max(3, Math.round(width / 18));
  const step = width / count;
  for (let i = 0; i < count; i++) {
    const x = left + i * step;
    const length = i % 2 === 0 ? 26 : 16;
    g.fillTriangle(x, top + 13, x + step, top + 13, x + step / 2, top + 13 + length);
  }
}

/** Two arrows on the platform, and a rail that shows how far it goes to each side. */
export function drawMovement(
  g: Phaser.GameObjects.Graphics,
  platform: Platform,
  left: number,
): void {
  const { top, moveRange } = platform;
  const width = platform.right - platform.left;
  const center = left + width / 2;
  const y = top + 84;
  g.fillStyle(COLORS.white, 0.9);
  g.fillTriangle(center - 24, y, center - 8, y - 11, center - 8, y + 11);
  g.fillTriangle(center + 24, y, center + 8, y - 11, center + 8, y + 11);

  const railLeft = platform.left - moveRange;
  const railRight = platform.right + moveRange;
  g.lineStyle(3, COLORS.white, 0.45);
  g.lineBetween(railLeft, top - 8, railLeft, top + 26);
  g.lineBetween(railRight, top - 8, railRight, top + 26);
  g.lineBetween(railLeft, top + 9, left, top + 9);
  g.lineBetween(left + width, top + 9, railRight, top + 9);
}
