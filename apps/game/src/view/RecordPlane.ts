import type { RecordNews } from '@nailed/contracts';
import type Phaser from 'phaser';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import { TEXTS } from '../config/texts.ts';
import { COLORS, cssColor, FONT } from './colors.ts';
import { box, circle, drawOutlines, drawShapes, ellipse, fill, line } from './shapes.ts';

/** Below the score and its tags, and above the messages of the game. In logical pixels. */
const TOP = 240;
/** Logical pixels per second: there is time to read it, and it leaves soon. */
const SPEED = 210;
/** With less motion the banner stays still this long. */
const STILL_SECONDS = 5;
const FADE_SECONDS = 0.35;
/** During a rescue, only the nail matters. */
const NAIL_ALPHA = 0.3;

const BANNER_HEIGHT = 50;
const PADDING = 22;
/** From the middle of the plane to its nose, and to the start of the banner. */
const NOSE = 62;
const ROPE_END = 104;
const TAIL = 34;
const OUTLINE = 3;

const SCARF = 0xffb02e;
const METAL = 0xc9d3ea;
const SKIN = 0xffd9b3;
const GLASS = 0x8fe0ff;

/** It flies to the left. Drawn for this game, around its middle. */
const PLANE = [
  // Tail.
  fill('M34 -6 L50 -32 Q60 -36 62 -26 L60 2 Z', 0xee4b3e, true),
  // Head of the pilot, with a cap and goggles, and a scarf in the wind.
  line('M10 -18 Q24 -24 34 -18', SCARF, 7, true),
  circle(2, -25, 12, SKIN, true),
  fill('M-10 -26 Q-10 -40 3 -39 Q16 -38 14 -24 L8 -28 Z', 0x7a4a2b, true),
  ellipse(-5, -25, 5, 4.5, GLASS, { outlined: true }),
  // Body.
  fill('M-50 -14 Q-20 -22 12 -16 L60 -8 Q64 0 56 4 L10 18 Q-34 22 -50 12 Z', 0xee4b3e, true),
  fill('M-46 2 Q0 8 58 -1 L56 4 L10 18 Q-34 22 -50 12 Z', 0xb5312a),
  // Engine.
  box(-58, -15, 14, 28, 5, METAL, true),
  // Wheels.
  line('M-18 18 L-22 28', METAL, 4, true),
  circle(-22, 31, 7, 0x2c3a66, true),
  // Wings.
  box(-28, 2, 50, 11, 5, 0xfffaf0, true),
  box(40, -8, 24, 7, 3, 0xfffaf0, true),
];

/** A plane behind the platforms, with the record of another player. One at a time. */
export class RecordPlane {
  readonly #layer: Phaser.GameObjects.Layer;
  readonly #container: Phaser.GameObjects.Container;
  readonly #plane: Phaser.GameObjects.Graphics;
  /** The propeller, the rope and the end of the banner, which move. */
  readonly #live: Phaser.GameObjects.Graphics;
  readonly #banner: Phaser.GameObjects.Graphics;
  readonly #text: Phaser.GameObjects.Text;
  #scale = 1;
  #width = 0;
  #y = 0;
  /** Logical pixels flown, or undefined when there is no plane. */
  #flown: number | undefined;
  #time = 0;
  #bannerWidth = 0;
  #alpha = 1;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.#layer = layer;
    this.#plane = scene.add.graphics();
    this.#live = scene.add.graphics();
    this.#banner = scene.add.graphics();
    this.#text = scene.add.text(0, 0, '', {
      fontFamily: FONT,
      fontStyle: '800',
      color: cssColor(COLORS.navy),
    });
    this.#text.setOrigin(0, 0.5);
    this.#container = scene.add.container(0, 0, [
      this.#live,
      this.#plane,
      this.#banner,
      this.#text,
    ]);
    this.#container.setVisible(false);
    layer.add(this.#container);
  }

  get isBusy(): boolean {
    return this.#flown !== undefined;
  }

  show({ rank, points, nickname }: RecordNews): void {
    this.#text.setText(TEXTS.recordNews(rank, points, nickname));
    this.#flown = 0;
    this.#time = 0;
    this.#draw();
  }

  /** After the shade, so it can also be read with high contrast. */
  layout(width: number, height: number, scale: number, top: number): void {
    this.#layer.bringToTop(this.#container);
    this.#width = width;
    this.#scale = scale;
    this.#y = Math.min(top + TOP * scale, height * 0.45);
    // The letters are made in the size of the screen, so they are never blurry.
    this.#text.setFontSize(28 * scale).setScale(1 / scale);
    this.#draw();
  }

  /** With 0 seconds it stays where it is, behind the pause. */
  update(isNailed: boolean, deltaSeconds: number): void {
    if (this.#flown === undefined) return;
    this.#time += deltaSeconds;
    this.#flown += SPEED * deltaSeconds;
    const isStill = ACCESSIBILITY.reduceMotion;
    const screen = this.#width / this.#scale;
    const length = ROPE_END + this.#bannerWidth + TAIL;
    const isOver = isStill ? this.#time > STILL_SECONDS : this.#flown > screen + NOSE * 2 + length;
    if (isOver) {
      this.#flown = undefined;
      this.#container.setVisible(false);
      return;
    }

    const target = isNailed ? NAIL_ALPHA : 1;
    this.#alpha += (target - this.#alpha) * (1 - Math.exp(-10 * deltaSeconds));
    this.#plane.setVisible(!isStill);
    this.#live.setVisible(!isStill);
    this.#container.setVisible(true);
    if (isStill) {
      // Only the sign, in the middle and never wider than the screen.
      const fit = Math.min(1, (screen * 0.94) / this.#bannerWidth);
      const middle = ROPE_END + this.#bannerWidth / 2;
      const fade = Math.min(this.#time, STILL_SECONDS - this.#time) / FADE_SECONDS;
      this.#container
        .setScale(this.#scale * fit)
        .setPosition(this.#width / 2 - middle * this.#scale * fit, this.#y)
        .setAlpha(this.#alpha * Math.min(1, Math.max(0, fade)));
      return;
    }
    const x = screen + NOSE - this.#flown;
    const bob = Math.sin(this.#time * 2.2) * 4;
    this.#container
      .setScale(this.#scale)
      .setPosition(x * this.#scale, this.#y + bob * this.#scale)
      .setAlpha(this.#alpha);
    this.#animate();
  }

  /** What does not change in the whole flight. */
  #draw(): void {
    if (this.#flown === undefined) return;
    this.#text.setColor(cssColor(COLORS.navy)).setPosition(ROPE_END + PADDING, 1);
    this.#bannerWidth = this.#text.width / this.#scale + PADDING * 2;
    drawOutlines(this.#plane.clear(), PLANE, COLORS.navy, OUTLINE);
    drawShapes(this.#plane, PLANE);
    const g = this.#banner.clear();
    const top = -BANNER_HEIGHT / 2;
    g.fillStyle(COLORS.navy).fillRoundedRect(
      ROPE_END - OUTLINE,
      top - OUTLINE,
      this.#bannerWidth + OUTLINE * 2,
      BANNER_HEIGHT + OUTLINE * 2,
      8,
    );
    g.fillStyle(COLORS.yellow).fillRoundedRect(ROPE_END, top, this.#bannerWidth, BANNER_HEIGHT, 6);
  }

  #animate(): void {
    const g = this.#live.clear();
    // The propeller, seen from its side.
    const blade = 27 * Math.abs(Math.cos(this.#time * 34));
    g.fillStyle(COLORS.navy).fillEllipse(-61, -1, 9, 16 + blade * 2 + OUTLINE * 2);
    g.fillStyle(METAL).fillEllipse(-61, -1, 4, 12 + blade * 2);
    // Two ropes to the corners of the banner.
    g.lineStyle(3, COLORS.navy);
    for (const side of [-1, 1]) g.lineBetween(56, -2, ROPE_END, side * (BANNER_HEIGHT / 2 - 5));
    // The end of the banner, open in two and moving with the wind.
    const start = ROPE_END + this.#bannerWidth - 6;
    const wave = Math.sin(this.#time * 9) * 5;
    const half = BANNER_HEIGHT / 2;
    const tail = (grown: number) => {
      g.beginPath();
      g.moveTo(start, -half - grown);
      g.lineTo(start + TAIL + grown * 2, -half + wave - grown);
      g.lineTo(start + TAIL * 0.5 + grown, wave * 0.5);
      g.lineTo(start + TAIL + grown * 2, half + wave + grown);
      g.lineTo(start, half + grown);
      g.closePath();
      g.fillPath();
    };
    g.fillStyle(COLORS.navy);
    tail(OUTLINE);
    g.fillStyle(0xf2c420);
    tail(0);
  }
}
