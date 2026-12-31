import type Phaser from 'phaser';
import type { Point } from './shapes.ts';
import { COLORS } from './colors.ts';

const GAP = 17;
const FADE_SECONDS = 0.35;

/** Dots along the path of a jump. They fade when it ends. */
export class FlightTrail {
  #dots: Point[] = [];
  #alpha = 0;

  clear(): void {
    this.#dots = [];
  }

  update(flying: boolean, position: Point, deltaSeconds: number): void {
    if (!flying) {
      this.#alpha = Math.max(0, this.#alpha - deltaSeconds / FADE_SECONDS);
      return;
    }
    this.#alpha = 1;
    const last = this.#dots.at(-1);
    if (!last) {
      this.#dots.push(position);
      return;
    }
    const dx = position.x - last.x;
    const dy = position.y - last.y;
    const distance = Math.hypot(dx, dy);
    // Always at the same distance, whatever the speed and the frame rate.
    for (let at = GAP; at <= distance; at += GAP) {
      const t = at / distance;
      this.#dots.push({ x: last.x + dx * t, y: last.y + dy * t });
    }
  }

  draw(g: Phaser.GameObjects.Graphics): void {
    if (this.#alpha <= 0) return;
    g.fillStyle(COLORS.white, this.#alpha * 0.9);
    for (const { x, y } of this.#dots) g.fillCircle(x, y, 2.8);
  }
}
