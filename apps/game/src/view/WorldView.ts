import type { Platform, Simulation } from '@nailed/core';
import Phaser from 'phaser';

const COLORS = {
  platform: 0x3d5a80,
  platformTop: 0x98c1d9,
  character: 0xee6c4d,
  characterDark: 0x9c3d28,
  pole: 0xffd166,
  panel: 0x0b132b,
  white: 0xffffff,
  green: 0x2dc653,
  red: 0xef476f,
};

const BODY_WIDTH = 30;
const BODY_HEIGHT = 46;
const POLE_LENGTH = 120;
const PILLAR_DEPTH = 2400;
const CURVE_POINTS = 12;

/** Draws the simulation with plain rectangles. Only reads it, never changes it. */
export class WorldView {
  readonly #graphics: Phaser.GameObjects.Graphics;
  readonly #curve = Array.from({ length: CURVE_POINTS + 1 }, () => new Phaser.Math.Vector2());
  /** Visual distance between the drawn body and its simulated position. */
  #offsetX = 0;
  #previous: Platform | undefined;
  #lastCurrent: Platform | undefined;

  constructor(graphics: Phaser.GameObjects.Graphics) {
    this.#graphics = graphics;
  }

  reset(): void {
    this.#offsetX = 0;
    this.#previous = undefined;
    this.#lastCurrent = undefined;
  }

  draw(simulation: Simulation, x: number, y: number, deltaSeconds: number): void {
    const g = this.#graphics;
    const { currentPlatform: current, nextPlatform: next, phase, power } = simulation;
    if (this.#lastCurrent !== current) {
      this.#previous = this.#lastCurrent;
      this.#lastCurrent = current;
    }

    g.clear();
    if (this.#previous) this.#drawPlatform(this.#previous);
    this.#drawPlatform(current);
    this.#drawPlatform(next);

    const targetOffset = this.#targetOffset(simulation, x);
    this.#offsetX += (targetOffset - this.#offsetX) * (1 - Math.exp(-28 * deltaSeconds));
    const bodyX = x + this.#offsetX;

    if (phase === 'nailed' && simulation.nail) {
      this.#drawNailedPole(x, y, bodyX);
    } else if (phase === 'charging') {
      this.#drawPlantedPole(Math.min(x + 16, current.right - 3), current.top, bodyX, y, power);
    } else {
      this.#drawCarriedPole(bodyX, y, phase === 'flying' || phase === 'rescuing');
    }

    // Nailed, the body hangs from the pole instead of standing on its feet.
    this.#drawBody(bodyX, phase === 'nailed' ? y + BODY_HEIGHT : y);

    if (phase === 'charging') this.#drawPowerBar(bodyX - 44, y, power);
    if (phase === 'nailed') this.#drawRescueIndicator(simulation, x, next.top - 100);
  }

  #targetOffset(simulation: Simulation, x: number): number {
    const { phase, power, currentPlatform, nextPlatform } = simulation;
    // Lean back while charging, without leaving the platform.
    if (phase === 'charging') return Math.max(-34 * power, Math.min(0, currentPlatform.left - x));
    if (phase === 'nailed') return -46;
    if (phase === 'rescuing') return -10;
    // Falling along the wall, keep the whole body outside.
    const falling = phase === 'falling' || phase === 'gameOver';
    if (falling && x <= nextPlatform.left) {
      return Math.min(0, nextPlatform.left - BODY_WIDTH / 2 - x);
    }
    return 0;
  }

  #drawPlatform(platform: Platform): void {
    const g = this.#graphics;
    const width = platform.right - platform.left;
    g.fillStyle(COLORS.platform).fillRect(platform.left, platform.top, width, PILLAR_DEPTH);
    g.fillStyle(COLORS.platformTop).fillRect(platform.left, platform.top, width, 10);
  }

  #drawBody(x: number, feetY: number): void {
    const g = this.#graphics;
    const left = x - BODY_WIDTH / 2;
    const top = feetY - BODY_HEIGHT;
    g.fillStyle(COLORS.character).fillRect(left, top, BODY_WIDTH, BODY_HEIGHT);
    g.fillStyle(COLORS.characterDark).fillRect(left, feetY - 12, BODY_WIDTH, 12);
    g.fillStyle(COLORS.white).fillRect(x + 3, top + 9, 8, 8);
  }

  #drawCarriedPole(x: number, feetY: number, flying: boolean): void {
    const handY = feetY - BODY_HEIGHT * 0.55;
    const half = POLE_LENGTH / 2;
    const slope = flying ? 0.3 : 0.12;
    this.#strokeCurve(x - half, handY - half * slope, x, handY, x + half, handY + half * slope);
  }

  /** Planted just in front of the character. The more power, the more it bends. */
  #drawPlantedPole(baseX: number, baseY: number, x: number, feetY: number, power: number): void {
    const gripX = x - 4;
    const gripY = feetY - BODY_HEIGHT - 58 + 62 * power;
    const bendX = (baseX + gripX) / 2 + 12 + 70 * power;
    const bendY = (baseY + gripY) / 2 - 30 * power;
    this.#strokeCurve(baseX, baseY, bendX, bendY, gripX, gripY);
  }

  #drawNailedPole(wallX: number, wallY: number, bodyX: number): void {
    const tipX = wallX + 18;
    const endX = bodyX - 22;
    this.#strokeCurve(tipX, wallY - 6, (tipX + endX) / 2, wallY - 12, endX, wallY + 12);
  }

  #strokeCurve(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number): void {
    this.#curve.forEach((point, i) => {
      const t = i / CURVE_POINTS;
      const u = 1 - t;
      point.x = u * u * x0 + 2 * u * t * cx + t * t * x1;
      point.y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    });
    this.#graphics.lineStyle(7, COLORS.pole).strokePoints(this.#curve);
  }

  #drawPowerBar(x: number, feetY: number, power: number): void {
    const g = this.#graphics;
    const height = 96;
    const bottom = feetY - 4;
    g.fillStyle(COLORS.panel).fillRect(x - 9, bottom - height - 3, 18, height + 6);
    g.fillStyle(COLORS.pole).fillRect(x - 6, bottom - height * power, 12, height * power);
  }

  #drawRescueIndicator(simulation: Simulation, x: number, y: number): void {
    const nail = simulation.nail;
    if (!nail) return;
    const g = this.#graphics;
    const width = 260;
    const height = 34;
    const left = x - width / 2;
    g.fillStyle(COLORS.white).fillRect(left - 5, y - 5, width + 10, height + 20);
    g.fillStyle(COLORS.panel).fillRect(left, y, width, height);
    g.fillStyle(COLORS.green).fillRect(
      left + width * nail.greenStart,
      y,
      width * (nail.greenEnd - nail.greenStart),
      height,
    );
    g.fillStyle(COLORS.red).fillRect(left, y + height + 3, width * simulation.rescueTimeLeft, 9);
    const markerX = left + width * simulation.marker;
    g.fillStyle(COLORS.panel).fillRect(markerX - 7, y - 14, 14, height + 28);
    g.fillStyle(COLORS.white).fillRect(markerX - 4, y - 11, 8, height + 22);
  }
}
