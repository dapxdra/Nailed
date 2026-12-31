import type { Balance, Simulation } from '@nailed/core';
import type Phaser from 'phaser';
import type { Skin } from '../config/skins/Skin.ts';
import type { GhostRun } from '../online/GhostRun.ts';
import { CharacterView } from './CharacterView.ts';

const ALPHA = 0.42;

/** The friend of a challenge: always behind the player, and semitransparent. */
export class GhostView {
  readonly #graphics: Phaser.GameObjects.Graphics;
  readonly #balance: Balance;
  #ghost: { readonly run: GhostRun; readonly character: CharacterView } | undefined;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, balance: Balance) {
    this.#balance = balance;
    // Fades the whole drawing at once, so its parts do not show through each other.
    this.#graphics = scene.add.graphics({ cleanAlpha: true }).setAlpha(ALPHA);
    layer.add(this.#graphics);
  }

  /** Without a run there is no ghost. */
  show(run: GhostRun | undefined, skin: Skin): void {
    this.#ghost = run && { run, character: new CharacterView(this.#balance, skin) };
    this.#graphics.setVisible(false);
  }

  tick(player: Simulation): void {
    if (!this.#ghost) return;
    const { run, character } = this.#ghost;
    const events = run.follow(player);
    // It appears standing on the platform.
    if (!events) character.reset();
    else for (const event of events) character.onEvent(event);
  }

  /** `alpha` is how far the next tick is, and `nextLeft` the next platform of the player. */
  draw(player: Simulation, nextLeft: number, alpha: number, deltaSeconds: number): void {
    const isVisible = this.#ghost?.run.isVisible ?? false;
    this.#graphics.setVisible(isVisible);
    if (!this.#ghost || !isVisible) return;
    const { run, character } = this.#ghost;
    const { x, y } = run.simulation.position;
    this.#graphics.clear().setPosition(run.offset(player, nextLeft), 0);
    character.draw(
      this.#graphics,
      run.simulation,
      run.previousX + (x - run.previousX) * alpha,
      run.previousY + (y - run.previousY) * alpha,
      deltaSeconds,
    );
  }
}
