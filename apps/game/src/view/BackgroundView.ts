import type Phaser from 'phaser';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import { LANDSCAPES } from '../config/landscapes/index.ts';
import type { BackgroundLayer, Landscape } from '../config/landscapes/Landscape.ts';
import { mixColors } from './colors.ts';

/** Height of the horizon on screen: 0 is the top and 1 the bottom. */
const HORIZON = 0.6;
const CHANGE_SECONDS = 1.8;
/** How far the scenery goes down to leave, and comes up to arrive. */
const TRAVEL = 1150;
/** With less motion everything stays as it is at this moment, without lightning or shooting stars. */
export const STILL_TIME = 4;

interface Copy {
  readonly still: Phaser.GameObjects.Graphics;
  /** For what changes with the time. */
  readonly live: Phaser.GameObjects.Graphics | undefined;
}

interface Strip {
  readonly layer: BackgroundLayer;
  readonly copies: Copy[];
}

interface Scenery {
  readonly landscape: Landscape;
  readonly light: Phaser.GameObjects.Graphics | undefined;
  readonly strips: Strip[];
  /** From 0, below the screen, to 1, in its place. */
  shown: number;
}

/** Sky and scenery, in screen coordinates. Almost every drawing is made once and only moves. */
export class BackgroundView {
  readonly #scene: Phaser.Scene;
  readonly #parent: Phaser.GameObjects.Layer;
  readonly #sky: Phaser.GameObjects.Graphics;
  readonly #sceneries: Scenery[];
  #current: Scenery;
  #skyColor: number;
  #skyFrom: number;
  #width = 0;
  #height = 0;
  #horizon = 0;
  #scale = 1;
  #time = 0;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Layer) {
    this.#scene = scene;
    this.#parent = parent;
    this.#sky = scene.add.graphics();
    parent.add(this.#sky);
    const create = (landscape: Landscape): Scenery => {
      const light = landscape.light && scene.add.graphics();
      if (light) {
        landscape.light?.draw(light);
        parent.add(light);
      }
      return {
        landscape,
        light,
        strips: landscape.layers.map((layer) => ({ layer, copies: [] })),
        shown: 0,
      };
    };
    const [first, ...others] = LANDSCAPES;
    this.#current = create(first);
    this.#sceneries = [this.#current, ...others.map(create)];
    this.#skyColor = this.#skyFrom = first.sky;
  }

  /** The change is gradual, except at the start of a run. */
  show(landscape: Landscape, immediately = false): void {
    const next = this.#sceneries.find((scenery) => scenery.landscape === landscape);
    if (!next) return;
    if (next !== this.#current) this.#skyFrom = this.#skyColor;
    this.#current = next;
    if (!immediately) return;
    for (const scenery of this.#sceneries) scenery.shown = scenery === next ? 1 : 0;
  }

  layout(width: number, height: number, scale: number): void {
    this.#width = width;
    this.#height = height;
    this.#horizon = height * HORIZON;
    this.#scale = scale;
    for (const { strips } of this.#sceneries) {
      for (const { layer, copies } of strips) {
        const needed = Math.ceil(width / (layer.period * scale)) + 1;
        while (copies.length < needed) {
          const still = this.#scene.add.graphics();
          layer.draw(still, layer.period);
          this.#parent.add(still);
          const live = layer.animate && this.#scene.add.graphics();
          if (live) this.#parent.add(live);
          copies.push({ still, live });
        }
      }
    }
    // New copies were added at the end: put every strip back in its order.
    for (const { strips } of this.#sceneries) {
      for (const { still, live } of strips.flatMap(({ copies }) => copies)) {
        this.#parent.bringToTop(still);
        if (live) this.#parent.bringToTop(live);
      }
    }
  }

  /** `worldX` is the point of the world in the middle of the screen. */
  update(worldX: number, deltaSeconds: number): void {
    this.#time += deltaSeconds;
    for (const scenery of this.#sceneries) {
      const change = deltaSeconds / CHANGE_SECONDS;
      const isCurrent = scenery === this.#current;
      scenery.shown = Math.min(1, Math.max(0, scenery.shown + (isCurrent ? change : -change)));
      this.#place(scenery, worldX);
    }
    this.#skyColor = mixColors(this.#skyFrom, this.#current.landscape.sky, this.#current.shown);
    this.#sky.clear().fillStyle(this.#skyColor).fillRect(0, 0, this.#width, this.#height);
  }

  #place({ landscape, light, strips, shown }: Scenery, worldX: number): void {
    const still = ACCESSIBILITY.reduceMotion;
    const time = still ? STILL_TIME : this.#time;
    // It leaves speeding up and arrives slowing down. With less motion it only fades.
    const hidden = still ? 0 : (1 - shown) ** 2;
    const alpha = still ? shown : 1;
    const scale = this.#scale;
    if (light && landscape.light) {
      light
        .setVisible(shown > 0)
        .setPosition(
          this.#width * landscape.light.x,
          this.#horizon + (landscape.light.y + hidden * TRAVEL) * scale,
        )
        .setScale(scale)
        .setAlpha(alpha);
    }
    strips.forEach(({ layer, copies }, depth) => {
      const period = layer.period * scale;
      const travelled = still ? 0 : worldX * layer.parallax;
      const moved = (travelled + time * layer.drift) * scale;
      const start = -(((moved % period) + period) % period);
      // The closest strips travel more, so they open like a curtain.
      const y = this.#horizon + hidden * (TRAVEL + depth * 160) * scale;
      copies.forEach((copy, i) => {
        const { live } = copy;
        const x = start + i * period;
        const isVisible = shown > 0 && x < this.#width;
        copy.still.setVisible(isVisible).setPosition(x, y).setScale(scale).setAlpha(alpha);
        if (!live) return;
        live.setVisible(isVisible).setPosition(x, y).setScale(scale).setAlpha(alpha);
        if (isVisible) layer.animate?.(live.clear(), time, layer.period);
      });
    });
  }
}
