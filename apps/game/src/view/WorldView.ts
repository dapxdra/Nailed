import type { Balance, Platform, Point, Simulation, SimulationEvent } from '@nailed/core';
import type Phaser from 'phaser';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import { landscapeAt } from '../config/landscapes/index.ts';
import type { Skin } from '../config/skins/Skin.ts';
import { CharacterView } from './CharacterView.ts';
import { COLORS, mixColors } from './colors.ts';
import { drawMovement, drawWindFlag } from './EffectsView.ts';
import { FlightTrail } from './FlightTrail.ts';
import { GhostView } from './GhostView.ts';
import { INDICATOR } from './framing.ts';
import { HomeStage } from './HomeStage.ts';
import type { Intro } from './Intro.ts';
import { Particles } from './Particles.ts';
import { materialsOf, PlatformView } from './PlatformView.ts';

/** Speed of the decorations while the character hangs from the nail. */
const SLOW_MOTION = 0.3;

/** Draws the simulation. Only reads it, never changes it. */
export class WorldView {
  readonly #graphics: Phaser.GameObjects.Graphics;
  readonly #balance: Balance;
  readonly #platforms: PlatformView;
  /** Behind everything but the platforms. */
  readonly ghost: GhostView;
  /** Where the character warms up, to the left of the first platform. */
  readonly home: HomeStage;
  #character: CharacterView;
  readonly #trail = new FlightTrail();
  readonly #particles = new Particles();
  /** Mark left on the wall by the last nail. */
  #scar: { x: number; y: number; platformIndex: number; color: number } | undefined;
  /** Spring that sinks the platform a little on every landing. */
  #dip = 0;
  #dipSpeed = 0;
  /** Seconds since the last nail. */
  #nailTime = 0;
  #time = 0;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, balance: Balance, skin: Skin) {
    this.#balance = balance;
    this.#platforms = new PlatformView(scene, layer, balance);
    this.home = new HomeStage(scene, layer, balance);
    this.ghost = new GhostView(scene, layer, balance);
    this.#graphics = scene.add.graphics();
    layer.add(this.#graphics);
    this.#character = new CharacterView(balance, skin);
  }

  /** Before a run starts: the new one appears standing. */
  setSkin(skin: Skin): void {
    this.#character = new CharacterView(this.#balance, skin);
  }

  /** The colors have changed. */
  redraw(): void {
    this.#platforms.redraw();
    this.home.redraw();
  }

  reset(): void {
    this.#platforms.reset();
    this.#character.reset();
    this.#particles.clear();
    this.#trail.clear();
    this.#scar = undefined;
    this.#dip = 0;
    this.#dipSpeed = 0;
  }

  /** The character appears where it has to be, without a trip from where it was. */
  settle(): void {
    this.#character.reset();
    this.#trail.clear();
  }

  onEvent(
    event: SimulationEvent,
    simulation: Simulation,
    { x, y }: Readonly<Point> = simulation.position,
  ): void {
    this.#character.onEvent(event);
    const { dust } = landscapeAt(simulation.currentPlatform.index, this.#balance);
    switch (event) {
      case 'launched':
        this.#trail.clear();
        this.#particles.dust(x, y, dust, 0.5);
        break;
      case 'landed':
      case 'hopped':
      case 'rescued':
        this.#dipSpeed = 190;
        this.#particles.dust(x, y, dust, 0.8);
        break;
      case 'perfect':
        this.#dipSpeed = 240;
        this.#particles.dust(x, y, dust, 1);
        this.#particles.sparkles(x, y - 30);
        break;
      case 'nailed': {
        const { index } = simulation.nextPlatform;
        const { nailable, hard } = materialsOf(landscapeAt(index, this.#balance));
        this.#nailTime = 0;
        this.#scar = { x, y, platformIndex: index, color: mixColors(hard, 0x000000, 0.45) };
        this.#particles.splinters(x, y, nailable, hard);
        break;
      }
      default:
        break;
    }
  }

  /**
   * `nextLeft` is the interpolated left edge of the next platform, which may be moving. With an
   * `intro`, the character is still on its way to the run.
   */
  draw(
    simulation: Simulation,
    x: number,
    y: number,
    nextLeft: number,
    deltaSeconds: number,
    intro?: Intro,
  ): void {
    const g = this.#graphics.clear();
    const { currentPlatform: current, nextPlatform: next, phase } = simulation;
    this.#updateDip(deltaSeconds);
    this.#nailTime += deltaSeconds;
    this.#time += deltaSeconds;

    this.home.draw(intro ? this.#dip : 0, deltaSeconds);
    this.#platforms.place(current, current.left, intro ? 0 : this.#dip, deltaSeconds);
    const rise = this.#platforms.place(next, nextLeft, 0, deltaSeconds);
    this.#platforms.endFrame();

    if (next.moveRange > 0) drawMovement(g, next, nextLeft);
    if (next.wind !== 0) this.#drawFlag(next, nextLeft, rise);
    this.#drawScar(next.index);

    if (intro) {
      this.#drawIntro(intro, deltaSeconds);
      return;
    }

    const grounded = phase === 'idle' || phase === 'charging' || phase === 'landed';
    const nailed = phase === 'nailed';
    if (nailed) {
      // The hit explodes at full speed, and then the pieces float, behind to show the face.
      const slowdown = SLOW_MOTION + (1 - SLOW_MOTION) * Math.exp(-14 * this.#nailTime);
      const speed = ACCESSIBILITY.reduceMotion ? 1 : slowdown;
      this.#particles.draw(g, deltaSeconds * speed);
    }
    this.#trail.update(phase === 'flying', this.#character.center, deltaSeconds);
    this.#trail.draw(g);
    this.#character.draw(g, simulation, x, y + (grounded ? this.#dip : 0), deltaSeconds);
    if (!nailed) this.#particles.draw(g, deltaSeconds);

    if (phase === 'charging') this.#drawPowerBar(x - 92, y, simulation.power);
    if (nailed) this.#drawRescueIndicator(simulation, x, next.top - INDICATOR.above);
  }

  #drawIntro({ state, position }: Intro, deltaSeconds: number): void {
    const g = this.#graphics;
    const flying = state.phase === 'flying';
    this.#trail.update(flying, this.#character.center, deltaSeconds);
    this.#trail.draw(g);
    const y = position.y + (flying ? 0 : this.#dip);
    this.#character.draw(g, state, position.x, y, deltaSeconds);
    this.#particles.draw(g, deltaSeconds);
  }

  #updateDip(deltaSeconds: number): void {
    const steps = Math.max(1, Math.ceil(deltaSeconds * 120));
    const step = deltaSeconds / steps;
    for (let i = 0; i < steps; i++) {
      this.#dipSpeed += (-420 * this.#dip - 24 * this.#dipSpeed) * step;
      this.#dip += this.#dipSpeed * step;
    }
  }

  #drawFlag(next: Platform, nextLeft: number, rise: number): void {
    const x = nextLeft + next.right - next.left - 9;
    drawWindFlag(this.#graphics, x, next.top + rise, next.wind / this.#balance.maxWind, this.#time);
  }

  /** Hole and cracks in the wall. */
  #drawScar(nextIndex: number): void {
    const scar = this.#scar;
    if (!scar || nextIndex > scar.platformIndex + 2) return;
    const { x, y } = scar;
    const g = this.#graphics;
    g.fillStyle(scar.color);
    // Wide at the hole and sharp at the end, with a bend.
    for (const [bendX, bendY, endX, endY] of [
      [17, -9, 25, -29],
      [23, 3, 44, -3],
      [14, 13, 32, 22],
    ] as const) {
      g.fillTriangle(x, y - 6, x, y + 6, x + bendX, y + bendY);
      g.fillTriangle(x + bendX - 5, y + bendY, x + bendX, y + bendY + 4, x + endX, y + endY);
    }
  }

  #drawPowerBar(x: number, feetY: number, power: number): void {
    const g = this.#graphics;
    const height = 104;
    const bottom = feetY - 6;
    g.fillStyle(COLORS.outline).fillRoundedRect(x - 14, bottom - height - 7, 28, height + 14, 14);
    g.fillStyle(COLORS.navy).fillRoundedRect(x - 11, bottom - height - 4, 22, height + 8, 11);
    const filled = Math.max(14, height * power);
    g.fillStyle(COLORS.yellow).fillRoundedRect(x - 7, bottom - filled, 14, filled, 7);
  }

  #drawRescueIndicator(simulation: Simulation, x: number, y: number): void {
    const nail = simulation.nail;
    if (!nail) return;
    const g = this.#graphics;
    const { width, height } = INDICATOR;
    const left = x - width / 2;
    // It pops up with a small bounce.
    const time = Math.min(1, this.#nailTime / 0.16);
    const size = time < 1 ? 0.6 + 0.4 * time + 0.16 * Math.sin(time * Math.PI) : 1;
    g.save();
    g.translateCanvas(x, y + height / 2);
    g.scaleCanvas(size, size);
    g.translateCanvas(-x, -y - height / 2);

    g.fillStyle(COLORS.outline).fillRoundedRect(left - 12, y - 12, width + 24, height + 40, 22);
    g.fillStyle(COLORS.navy).fillRoundedRect(left - 8, y - 8, width + 16, height + 32, 18);
    g.fillStyle(COLORS.navyLight).fillRoundedRect(left, y, width, height, 11);
    // The green zone is taller than the bar: its shape also says where to press.
    const greenLeft = left + width * nail.greenStart;
    const greenWidth = width * (nail.greenEnd - nail.greenStart);
    g.fillStyle(COLORS.navy);
    g.fillRoundedRect(greenLeft - 4, y - 14, greenWidth + 8, height + 22, 9);
    g.fillStyle(COLORS.green).fillRoundedRect(greenLeft, y - 10, greenWidth, height + 14, 6);

    const timeWidth = Math.max(8, width * simulation.rescueTimeLeft);
    g.fillStyle(COLORS.navyLight).fillRoundedRect(left, y + height + 9, width, 8, 4);
    g.fillStyle(COLORS.red).fillRoundedRect(left, y + height + 9, timeWidth, 8, 4);

    const marker = left + width * simulation.marker;
    g.fillStyle(COLORS.navy).fillRoundedRect(marker - 10, y - 22, 20, height + 34, 10);
    g.fillStyle(COLORS.yellow).fillRoundedRect(marker - 6, y - 18, 12, height + 26, 6);
    g.restore();
  }
}
