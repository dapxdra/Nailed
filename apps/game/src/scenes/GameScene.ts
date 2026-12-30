import {
  DEFAULT_BALANCE,
  Simulation,
  type Balance,
  type EffectKind,
  type SimulationEvent,
} from '@nailed/core';
import Phaser from 'phaser';
import { playImpact } from '../audio/impact.ts';
import { OneButton } from '../input/OneButton.ts';
import { FixedStep } from '../loop/fixedStep.ts';
import { EffectsView } from '../view/EffectsView.ts';
import { frameJump, uiScale } from '../view/framing.ts';
import { Hud } from '../view/Hud.ts';
import { WorldView } from '../view/WorldView.ts';

export class GameScene extends Phaser.Scene {
  /** Edited live by the debug panel. */
  readonly balance: Balance = { ...DEFAULT_BALANCE };
  /** Set by the debug panel to repeat the same platforms in every run. */
  fixedSeed: number | undefined;
  /** Set by the debug panel to try any stage and effect. */
  readonly simulationOptions = { startPlatform: 0, forcedEffects: [] as EffectKind[] };

  #simulation!: Simulation;
  #loop!: FixedStep;
  #button!: OneButton;
  #view!: WorldView;
  #effects!: EffectsView;
  #hud!: Hud;
  #paused = false;
  #previousX = 0;
  #previousY = 0;
  #previousNextLeft = 0;
  #previousNextIndex = 0;

  constructor() {
    super('Game');
  }

  get seed(): number {
    return this.#simulation.seed;
  }

  create(): void {
    const world = this.add.layer();
    const hud = this.add.layer();
    const graphics = this.add.graphics();
    world.add(graphics);
    this.#view = new WorldView(graphics, this.balance);

    const weather = this.add.graphics();
    hud.add(weather);
    this.#effects = new EffectsView(weather);
    this.#hud = new Hud(this, hud);

    this.cameras.main.ignore(hud);
    this.cameras.add(0, 0, this.scale.width, this.scale.height).ignore(world);

    const surface = this.game.canvas.parentElement;
    if (!surface) throw new Error('The game canvas has no parent');
    this.#button = new OneButton(surface, {
      onAction: (action, time) => {
        if (this.#paused) {
          if (action === 'press') this.#resume();
        } else if (action === 'press' && this.#simulation.phase === 'gameOver') {
          this.restart();
        } else {
          this.#loop.push(action, time);
        }
      },
      onInterrupt: (time) => this.#pause(time),
    });

    this.scale.on(Phaser.Scale.Events.RESIZE, this.#layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.#layout, this);
      this.#button.destroy();
    });

    this.restart();
  }

  restart(): void {
    const seed = this.fixedSeed ?? crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
    this.#simulation = new Simulation(seed, this.balance, this.simulationOptions);
    this.#loop = new FixedStep(performance.now());
    this.#paused = false;
    this.#rememberPosition();
    this.#view.reset();
    this.#effects.reset();
    this.#hud.reset();
    this.cameras.main.resetFX();
    this.#layout();
  }

  override update(_time: number, deltaMs: number): void {
    // Same clock as the input events.
    const now = performance.now();
    this.#button.pollGamepads(now);

    let alpha = 1;
    if (!this.#paused) {
      alpha = this.#loop.advance(now, (actions) => {
        this.#rememberPosition();
        const { points } = this.#simulation.score;
        for (const event of this.#simulation.step(actions)) {
          this.#onEvent(event, this.#simulation.score.points - points);
        }
      });
    }

    const deltaSeconds = Math.min(deltaMs, 100) / 1000;
    const { x, y } = this.#simulation.position;
    const nextLeft = this.#nextLeft();
    // A platform that has just appeared has no previous position.
    const sameNext = this.#previousNextIndex === this.#simulation.nextPlatform.index;
    const previousNextLeft = sameNext ? this.#previousNextLeft : nextLeft;
    this.#moveCamera(1 - Math.exp(-9 * deltaSeconds));
    this.#view.draw(
      this.#simulation,
      this.#previousX + (x - this.#previousX) * alpha,
      this.#previousY + (y - this.#previousY) * alpha,
      previousNextLeft + (nextLeft - previousNextLeft) * alpha,
      deltaSeconds,
    );
    const { width, height } = this.scale;
    this.#effects.draw(
      this.#simulation.nextPlatform,
      this.balance,
      width,
      height,
      uiScale(width, height),
      this.#paused ? 0 : deltaSeconds,
    );
    this.#hud.update(
      this.#simulation,
      this.balance,
      this.cameras.main,
      this.#paused,
      this.#button.device,
      deltaSeconds,
    );
  }

  #rememberPosition(): void {
    this.#previousX = this.#simulation.position.x;
    this.#previousY = this.#simulation.position.y;
    this.#previousNextLeft = this.#nextLeft();
    this.#previousNextIndex = this.#simulation.nextPlatform.index;
  }

  #nextLeft(): number {
    return this.#simulation.nextPlatform.left + this.#simulation.nextPlatformOffset;
  }

  #onEvent(event: SimulationEvent, gained: number): void {
    if (event === 'nailed') {
      this.#onNailed();
    } else if (event === 'landed' || event === 'perfect' || event === 'rescued') {
      const { x, y } = this.#simulation.position;
      this.#hud.showLanding(event, gained, x, y);
    }
  }

  #onNailed(): void {
    this.cameras.main.shake(140, 0.012, true);
    if (this.sound instanceof Phaser.Sound.WebAudioSoundManager) playImpact(this.sound.context);
  }

  #pause(time: number): void {
    if (this.#paused || this.#simulation.phase === 'gameOver') return;
    this.#loop.push('cancel', time);
    this.#paused = true;
  }

  #resume(): void {
    this.#paused = false;
    this.#loop.resume(performance.now());
  }

  #moveCamera(amount: number): void {
    const { width, height } = this.scale;
    const { takeoff, currentPlatform, nextPlatform } = this.#simulation;
    const target = frameJump(takeoff.x, currentPlatform, nextPlatform, width, height);
    const camera = this.cameras.main;
    const zoom = camera.zoom + (target.zoom - camera.zoom) * amount;
    const centerX = camera.scrollX + width / 2;
    const centerY = camera.scrollY + height / 2;
    camera.setZoom(zoom);
    camera.setScroll(
      centerX + (target.centerX - centerX) * amount - width / 2,
      centerY + (target.centerY - centerY) * amount - height / 2,
    );
  }

  #layout(): void {
    const { width, height } = this.scale;
    // The safe area comes in CSS pixels.
    const safeTop = safeAreaTop() / this.scale.zoom;
    this.#hud.layout(width, height, uiScale(width, height), safeTop);
    this.#moveCamera(1);
  }
}

function safeAreaTop(): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--safe-top');
  return Number.parseFloat(value) || 0;
}
