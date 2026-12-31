import type Phaser from 'phaser';
import { COLORS } from './colors.ts';

const SHADE_ALPHA = 0.5;

/** Flat shade between the scenery and the world, to look only at the nail. */
export class ShadeView {
  readonly #graphics: Phaser.GameObjects.Graphics;
  readonly #layer: Phaser.GameObjects.Layer;
  #strength = 0;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.#layer = layer;
    this.#graphics = scene.add.graphics();
    layer.add(this.#graphics);
  }

  /** After the scenery, which may add drawings when the screen grows. */
  layout(width: number, height: number): void {
    this.#layer.bringToTop(this.#graphics);
    this.#graphics.clear().fillStyle(COLORS.navy).fillRect(0, 0, width, height);
  }

  update(nailed: boolean, deltaSeconds: number): void {
    const target = nailed ? SHADE_ALPHA : 0;
    this.#strength += (target - this.#strength) * (1 - Math.exp(-10 * deltaSeconds));
    this.#graphics.setVisible(this.#strength > 0.01).setAlpha(this.#strength);
  }
}
