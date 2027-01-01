import type { Balance, Platform } from '@nailed/core';
import type Phaser from 'phaser';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import { landscapeAt } from '../config/landscapes/index.ts';
import type { Landscape } from '../config/landscapes/Landscape.ts';
import { COLORS, mixColors } from './colors.ts';
import { platformZones } from './platformZones.ts';
import { decorationRng } from './random.ts';

type Graphics = Phaser.GameObjects.Graphics;

/** The next platform, the current one and some behind, which wide screens still show. */
const SLOTS = 5;
/** New platforms come up from below the screen. */
const RISE_DISTANCE = 520;
const RISE_SPEED = 13;
const DEPTH = 1800;
const SURFACE_HEIGHT = 16;

type Materials = Pick<Landscape, 'surface' | 'nailable' | 'hard'>;

/** The same ones everywhere: what can be nailed is light, and what cannot is almost black. */
export const HIGH_CONTRAST_MATERIALS: Materials = {
  surface: 0xffffff,
  nailable: 0xffd08a,
  hard: 0x10131f,
};

export function materialsOf(landscape: Landscape): Materials {
  return ACCESSIBILITY.highContrast ? HIGH_CONTRAST_MATERIALS : landscape;
}

interface Slot {
  readonly graphics: Graphics;
  platform: Platform | undefined;
  rise: number;
}

/** Each platform is drawn once, when it appears, and then only moves. */
export class PlatformView {
  readonly #balance: Balance;
  readonly #slots: Slot[];
  #isFirstFrame = true;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, balance: Balance) {
    this.#balance = balance;
    this.#slots = Array.from({ length: SLOTS }, () => {
      const graphics = scene.add.graphics().setVisible(false);
      layer.add(graphics);
      return { graphics, platform: undefined, rise: 0 };
    });
  }

  reset(): void {
    this.#isFirstFrame = true;
    for (const slot of this.#slots) {
      slot.platform = undefined;
      slot.graphics.setVisible(false);
    }
  }

  /** The colors have changed. */
  redraw(): void {
    for (const { graphics, platform } of this.#slots) {
      if (platform) this.#draw(graphics, platform);
    }
  }

  #draw(graphics: Graphics, platform: Platform): void {
    const landscape = landscapeAt(platform.index, this.#balance);
    drawPlatform(graphics.clear(), platform, landscape, this.#balance);
  }

  /** Shows a platform with its left end at a position. Returns how much it still has to rise. */
  place(platform: Platform, left: number, offsetY: number, deltaSeconds: number): number {
    const slot = this.#slots[platform.index % SLOTS];
    if (!slot) return 0;
    const { graphics } = slot;
    if (slot.platform?.index !== platform.index) {
      this.#draw(graphics.setVisible(true), platform);
      slot.rise = this.#isFirstFrame || ACCESSIBILITY.reduceMotion ? 0 : RISE_DISTANCE;
    }
    slot.platform = platform;
    slot.rise *= Math.exp(-RISE_SPEED * deltaSeconds);
    graphics.setPosition(left, platform.top + offsetY + slot.rise);
    return slot.rise;
  }

  endFrame(): void {
    this.#isFirstFrame = false;
  }
}

/** The materials change with the landscape, but the zones always look and measure the same. */
export function drawPlatform(
  g: Graphics,
  platform: Platform,
  landscape: Landscape,
  balance: Balance,
): void {
  const { highContrast } = ACCESSIBILITY;
  const { surface, nailable, hard } = materialsOf(landscape);
  const { width, perfectLeft, perfectRight, nailableBottom } = platformZones(platform, balance);
  g.fillStyle(hard).fillRect(0, nailableBottom, width, DEPTH);
  g.fillStyle(nailable).fillRect(0, 8, width, nailableBottom - 8);
  g.fillStyle(surface);
  g.fillRoundedRect(0, 0, width, SURFACE_HEIGHT, { tl: 8, tr: 8, bl: 0, br: 0 });
  if (highContrast) {
    // Over the dark scenery, the dark part needs a light edge.
    g.fillStyle(surface);
    for (const x of [0, width - 5]) g.fillRect(x, nailableBottom, 5, DEPTH);
  } else {
    landscape.drawMaterial?.(g, width, nailableBottom, decorationRng(platform.index));
    // A darker edge separates the wall from the scenery behind.
    g.fillStyle(mixColors(nailable, hard, 0.45)).fillRect(0, 20, 5, nailableBottom - 20);
    g.fillStyle(mixColors(hard, 0x000000, 0.25)).fillRect(0, nailableBottom, 5, DEPTH);
  }

  if (platform.icy) drawIce(g, width);
  // It stands out a little, so it is not only another color.
  g.fillStyle(COLORS.pink);
  g.fillRoundedRect(perfectLeft, -5, perfectRight - perfectLeft, SURFACE_HEIGHT + 3, 4);
}

/** Slab with reflections and icicles, so ice is recognizable by its shape. */
function drawIce(g: Graphics, width: number): void {
  g.fillStyle(COLORS.iceDark);
  const count = Math.max(3, Math.round(width / 18));
  const step = width / count;
  for (let i = 0; i < count; i++) {
    const x = i * step;
    g.fillTriangle(x, 14, x + step, 14, x + step / 2, i % 2 === 0 ? 42 : 30);
  }
  g.fillStyle(COLORS.ice).fillRoundedRect(0, 0, width, 17, { tl: 8, tr: 8, bl: 0, br: 0 });
  g.lineStyle(3, COLORS.white);
  for (let x = 16; x < width - 12; x += 34) g.lineBetween(x, 12, x + 7, 4);
}
