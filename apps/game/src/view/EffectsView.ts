import type { Balance, Platform } from '@nailed/core';
import type Phaser from 'phaser';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import type { Landscape } from '../config/landscapes/Landscape.ts';
import { COLORS } from './colors.ts';

type Graphics = Phaser.GameObjects.Graphics;

const WIND_STREAKS = 36;
const RAIN_DROPS = 80;
const SNOW_FLAKES = 60;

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

/** Wind, rain and snow over the whole screen. Only decoration: it does not affect the game. */
export class EffectsView {
  readonly #graphics: Graphics;
  readonly #streaks = createParticles(WIND_STREAKS);
  readonly #drops = createParticles(RAIN_DROPS);
  readonly #flakes = createParticles(SNOW_FLAKES);
  /** Shown strengths, from -1 to 1 and from 0 to 1. They follow the real ones smoothly. */
  #wind = 0;
  #rain = 0;
  #snow = 0;
  #time = 0;

  constructor(graphics: Graphics) {
    this.#graphics = graphics;
  }

  reset(): void {
    this.#wind = 0;
    this.#rain = 0;
    this.#snow = 0;
  }

  draw(
    next: Platform,
    landscape: Landscape,
    balance: Balance,
    width: number,
    height: number,
    scale: number,
    deltaSeconds: number,
  ): void {
    this.#time += deltaSeconds;
    const amount = 1 - Math.exp(-7 * deltaSeconds);
    this.#wind += (next.wind / Math.max(1, balance.maxWind) - this.#wind) * amount;
    this.#rain += ((next.rain ? 1 : 0) - this.#rain) * amount;
    this.#snow += ((landscape.particles === 'snow' ? 1 : 0) - this.#snow) * amount * 0.2;
    this.#graphics.clear();
    // The signs of the next jump and the flag already tell the same.
    if (ACCESSIBILITY.reduceMotion) return;
    const color = ACCESSIBILITY.highContrast ? COLORS.white : landscape.weather;
    this.#drawSnow(width, height, scale, deltaSeconds);
    this.#drawRain(color, width, height, scale, deltaSeconds);
    this.#drawWind(color, width, height, scale, deltaSeconds);
  }

  #drawWind(
    color: number,
    width: number,
    height: number,
    scale: number,
    deltaSeconds: number,
  ): void {
    const strength = Math.min(1, Math.abs(this.#wind));
    if (strength < 0.03) return;
    const g = this.#graphics;
    g.lineStyle(3 * scale, color, 0.35 + 0.3 * strength);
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

  #drawRain(
    color: number,
    width: number,
    height: number,
    scale: number,
    deltaSeconds: number,
  ): void {
    if (this.#rain < 0.03) return;
    const g = this.#graphics;
    g.lineStyle(3 * scale, color, 0.6 * this.#rain);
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

  #drawSnow(width: number, height: number, scale: number, deltaSeconds: number): void {
    if (this.#snow < 0.02) return;
    const g = this.#graphics;
    g.fillStyle(COLORS.white, 0.85 * this.#snow);
    this.#flakes.forEach((flake, i) => {
      const speed = 90 * scale * flake.factor * deltaSeconds;
      flake.y = wrap(flake.y + speed / height);
      flake.x = wrap(flake.x + (this.#wind * 520 * scale * flake.factor * deltaSeconds) / width);
      const sway = Math.sin(this.#time * 1.4 + i) * 12 * scale;
      const radius = 4.2 * flake.factor * scale;
      g.fillCircle(flake.x * width + sway, flake.y * (height + 20) - 10, radius);
    });
  }
}

/** A flag that points where the wind blows. The stronger, the longer and the more horizontal. */
export function drawWindFlag(g: Graphics, x: number, y: number, wind: number, time: number): void {
  const top = y - 74;
  const direction = Math.sign(wind);
  const strength = Math.min(1, Math.abs(wind));
  const length = 26 + 26 * strength;
  const droop = 20 * (1 - strength);
  g.lineStyle(9, COLORS.outline).lineBetween(x, y - 2, x, top - 3);
  g.lineStyle(4, COLORS.navy).lineBetween(x, y - 2, x, top - 1);

  // Two edges that wave together and meet at the end.
  const steps = 6;
  const point = (i: number, side: number): [number, number] => {
    const t = i / steps;
    const wave = Math.sin(time * (7 + 7 * strength) - t * 5) * 5 * t;
    return [x + direction * length * t, top + 11 + droop * t + wave + side * 11 * (1 - t * 0.75)];
  };
  const outline = (): void => {
    g.beginPath();
    g.moveTo(x, top);
    for (let i = 1; i <= steps; i++) g.lineTo(...point(i, -1));
    for (let i = steps; i >= 0; i--) g.lineTo(...point(i, 1));
    g.closePath();
  };
  g.lineStyle(5, COLORS.outline);
  outline();
  g.strokePath();
  g.fillStyle(COLORS.red);
  outline();
  g.fillPath();
}

/** Two arrows on the platform, and a rail that shows how far it goes to each side. */
export function drawMovement(g: Graphics, platform: Platform, left: number): void {
  const { top, moveRange } = platform;
  const width = platform.right - platform.left;
  const center = left + width / 2;
  const y = top + 84;
  g.fillStyle(COLORS.navy).fillRoundedRect(center - 32, y - 19, 64, 38, 19);
  g.fillStyle(COLORS.white);
  g.fillTriangle(center - 23, y, center - 6, y - 11, center - 6, y + 11);
  g.fillTriangle(center + 23, y, center + 6, y - 11, center + 6, y + 11);

  const railLeft = platform.left - moveRange;
  const railRight = platform.right + moveRange;
  for (const [size, color] of [
    [8, COLORS.navy],
    [3, COLORS.white],
  ] as const) {
    g.lineStyle(size, color);
    g.lineBetween(railLeft, top - 6, railLeft, top + 24);
    g.lineBetween(railRight, top - 6, railRight, top + 24);
    g.lineBetween(railLeft, top + 9, left, top + 9);
    g.lineBetween(left + width, top + 9, railRight, top + 9);
  }
}
