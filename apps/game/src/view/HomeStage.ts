import type { Balance, Platform } from '@nailed/core';
import type Phaser from 'phaser';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import { landscapeAt } from '../config/landscapes/index.ts';
import { COLORS } from './colors.ts';
import { drawPlatform, materialsOf } from './PlatformView.ts';

type Graphics = Phaser.GameObjects.Graphics;

const MAT = 0x7b61d9;
const MAT_LIGHT = 0x9a84ea;
const RADIO = 0xf08c2e;
const RADIO_DARK = 0xc96a16;
const STEEL = 0xa9bacb;
const STEEL_DARK = 0x5d6f86;

/** Beats per second of the music of the first landscape. */
const BEAT = 104 / 60;
const NOTE_COUNT = 3;
const NOTE_SECONDS = 2.7;

/** The platform of the home screen: a mat, a radio and some weights. */
export class HomeStage {
  readonly #balance: Balance;
  readonly #ground: Graphics;
  readonly #props: Graphics;
  #platform: Platform | undefined;
  #time = 0;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, balance: Balance) {
    this.#balance = balance;
    this.#ground = scene.add.graphics().setVisible(false);
    this.#props = scene.add.graphics().setVisible(false);
    layer.add(this.#ground);
    layer.add(this.#props);
  }

  show(platform: Platform): void {
    this.#platform = platform;
    this.#ground.setVisible(true);
    this.#props.setVisible(true);
    this.redraw();
  }

  /** The colors have changed. */
  redraw(): void {
    const platform = this.#platform;
    if (!platform) return;
    const landscape = landscapeAt(0, this.#balance);
    drawPlatform(this.#ground.clear(), platform, landscape, this.#balance);
    drawMat(this.#ground, (platform.right - platform.left) / 2, materialsOf(landscape).surface);
  }

  hide(): void {
    this.#platform = undefined;
    this.#ground.setVisible(false);
    this.#props.setVisible(false);
  }

  draw(offsetY: number, deltaSeconds: number): void {
    const platform = this.#platform;
    if (!platform) return;
    if (!ACCESSIBILITY.reduceMotion) this.#time += deltaSeconds;
    this.#ground.setPosition(platform.left, platform.top + offsetY);
    const g = this.#props.clear().setPosition(platform.left, platform.top + offsetY);
    const pulse = Math.exp(-5 * ((this.#time * BEAT) % 1));
    drawRadio(g, 42, pulse);
    drawNotes(g, 42, -58, this.#time);
    drawWeights(g, 240);
  }
}

/** It covers the pink mark, because nobody has to land here. */
function drawMat(g: Graphics, center: number, grass: number): void {
  g.fillStyle(grass).fillRect(center - 40, -6, 80, 22);
  g.fillStyle(MAT).fillRoundedRect(center - 62, -7, 124, 11, 5);
  g.fillStyle(MAT_LIGHT).fillRoundedRect(center - 58, -7, 116, 4, 2);
}

function drawRadio(g: Graphics, x: number, pulse: number): void {
  const hop = pulse * 2.5;
  g.save();
  g.translateCanvas(x, -hop);
  // The light outline of the characters, to belong to the same world.
  g.fillStyle(COLORS.outline).fillRoundedRect(-35, -43, 70, 46, 10);
  g.lineStyle(9, COLORS.outline).strokeRoundedRect(-19, -52, 38, 18, 7);
  g.lineStyle(4, STEEL_DARK).strokeRoundedRect(-19, -52, 38, 18, 7);
  g.fillStyle(RADIO_DARK).fillRoundedRect(-32, -40, 64, 40, 8);
  g.fillStyle(RADIO).fillRoundedRect(-32, -40, 64, 35, 8);
  g.fillStyle(COLORS.navy).fillRoundedRect(-9, -35, 18, 8, 3);
  g.fillStyle(COLORS.green).fillRect(-6, -33, 4 + 8 * pulse, 4);
  for (const side of [-19, 19]) {
    g.fillStyle(COLORS.navy).fillCircle(side, -18, 11);
    g.fillStyle(STEEL).fillCircle(side, -18, 6 + 2.5 * pulse);
    g.fillStyle(COLORS.navy).fillCircle(side, -18, 2.5);
  }
  g.fillStyle(COLORS.yellow).fillRoundedRect(-5, -17, 10, 5, 2);
  g.restore();
}

/** They go up from the radio, swinging. */
function drawNotes(g: Graphics, x: number, y: number, time: number): void {
  for (let i = 0; i < NOTE_COUNT; i++) {
    const t = (time / NOTE_SECONDS + i / NOTE_COUNT) % 1;
    const noteX = x - 12 + i * 11 - t * 26 + Math.sin(t * 9 + i * 2) * 7;
    const noteY = y - t * 78;
    const alpha = Math.min(1, t * 6, (1 - t) * 3);
    const size = 0.75 + 0.35 * t;
    const color = [COLORS.pink, COLORS.white, COLORS.yellow][i % 3] ?? COLORS.white;
    g.fillStyle(color, alpha);
    g.fillEllipse(noteX, noteY, 10 * size, 8 * size);
    g.fillRect(noteX + 2.5 * size, noteY - 18 * size, 2.6 * size, 18 * size);
    g.fillTriangle(
      noteX + 3 * size,
      noteY - 18 * size,
      noteX + 12 * size,
      noteY - 11 * size,
      noteX + 3 * size,
      noteY - 10 * size,
    );
  }
}

function drawWeights(g: Graphics, x: number): void {
  const pieces = (grow: number, handle: number, ball: number): void => {
    g.lineStyle(5 + grow * 2, handle).strokeCircle(x, -24, 8);
    g.fillStyle(ball).fillCircle(x, -11, 12 + grow);
  };
  pieces(3, COLORS.outline, COLORS.outline);
  pieces(0, STEEL_DARK, COLORS.pink);
  g.fillStyle(COLORS.white).fillCircle(x - 4, -15, 3);
}
