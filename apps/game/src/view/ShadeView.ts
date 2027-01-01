import type Phaser from 'phaser';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import { COLORS } from './colors.ts';

const NAIL_ALPHA = 0.5;
/** With high contrast, the scenery is always dark. */
export const CONTRAST_ALPHA = { normal: 0.78, nail: 0.88 };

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
    const { normal, nail } = ACCESSIBILITY.highContrast
      ? CONTRAST_ALPHA
      : { normal: 0, nail: NAIL_ALPHA };
    const target = nailed ? nail : normal;
    // While the game is stopped, only the settings can change it.
    const amount = deltaSeconds > 0 ? 1 - Math.exp(-10 * deltaSeconds) : 1;
    this.#strength += (target - this.#strength) * amount;
    this.#graphics.setVisible(this.#strength > 0.01).setAlpha(this.#strength);
  }
}
