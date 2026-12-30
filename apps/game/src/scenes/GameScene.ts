import { DEFAULT_BALANCE, Simulation, type Balance } from '@nailed/core';
import Phaser from 'phaser';
import { playImpact } from '../audio/impact.ts';
import { OneButton, type InputDevice } from '../input/OneButton.ts';
import { FixedStep } from '../loop/fixedStep.ts';
import { frameJump, uiScale } from '../view/framing.ts';
import { WorldView } from '../view/WorldView.ts';

const FONT = 'system-ui, sans-serif';

const BUTTON_NAMES: Record<InputDevice, string> = {
  touch: 'Toca',
  mouse: 'Haz clic',
  keyboard: 'Pulsa espacio',
  gamepad: 'Pulsa A',
};

export class GameScene extends Phaser.Scene {
  /** Edited live by the debug panel. */
  readonly balance: Balance = { ...DEFAULT_BALANCE };
  /** Set by the debug panel to repeat the same platforms in every run. */
  fixedSeed: number | undefined;

  #simulation!: Simulation;
  #loop!: FixedStep;
  #button!: OneButton;
  #view!: WorldView;
  #counter!: Phaser.GameObjects.Text;
  #message!: Phaser.GameObjects.Text;
  #hudCamera!: Phaser.Cameras.Scene2D.Camera;
  #paused = false;
  #previousX = 0;
  #previousY = 0;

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
    this.#view = new WorldView(graphics);

    this.#counter = this.add.text(0, 0, '0', { fontFamily: FONT, fontStyle: 'bold' });
    this.#counter.setOrigin(0.5, 0);
    this.#message = this.add.text(0, 0, '', {
      fontFamily: FONT,
      fontStyle: 'bold',
      align: 'center',
    });
    this.#message.setOrigin(0.5);
    hud.add([this.#counter, this.#message]);

    this.cameras.main.ignore(hud);
    this.#hudCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.#hudCamera.ignore(world);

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
    this.#simulation = new Simulation(seed, this.balance);
    this.#loop = new FixedStep(performance.now());
    this.#paused = false;
    this.#rememberPosition();
    this.#view.reset();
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
        for (const event of this.#simulation.step(actions)) {
          if (event === 'nailed') this.#onNailed();
        }
      });
    }

    const deltaSeconds = Math.min(deltaMs, 100) / 1000;
    const { x, y } = this.#simulation.position;
    this.#moveCamera(1 - Math.exp(-9 * deltaSeconds));
    this.#view.draw(
      this.#simulation,
      this.#previousX + (x - this.#previousX) * alpha,
      this.#previousY + (y - this.#previousY) * alpha,
      deltaSeconds,
    );
    this.#updateHud();
  }

  #rememberPosition(): void {
    this.#previousX = this.#simulation.position.x;
    this.#previousY = this.#simulation.position.y;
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
    const scale = uiScale(width, height);
    const pixelRatio = 1 / this.scale.zoom;
    this.#counter.setFontSize(72 * scale);
    this.#counter.setPosition(width / 2, safeAreaTop() * pixelRatio + 24 * scale);
    this.#message.setFontSize(38 * scale);
    this.#message.setPosition(width / 2, height * 0.27);
    this.#moveCamera(1);
  }

  #updateHud(): void {
    const { phase, platformsReached } = this.#simulation;
    this.#counter.setText(String(platformsReached));
    const button = BUTTON_NAMES[this.#button.device];
    let message = '';
    if (this.#paused) message = `Pausa\n${button} para seguir`;
    else if (phase === 'gameOver') message = `¡Caíste!\n${button} para reintentar`;
    else if (platformsReached === 0 && phase === 'idle') message = 'Mantén presionado';
    else if (platformsReached === 0 && phase === 'charging') message = 'Suelta para saltar';
    this.#message.setText(message);
  }
}

function safeAreaTop(): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--safe-top');
  return Number.parseFloat(value) || 0;
}
