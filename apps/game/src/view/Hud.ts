import type { Balance, EffectKind, LandingKind, Platform, Simulation } from '@nailed/core';
import type Phaser from 'phaser';
import { TEXTS } from '../config/texts.ts';
import type { InputDevice } from '../input/OneButton.ts';
import type { Insets } from '../ui/Menu.ts';
import { COLORS, cssColor, FONT } from './colors.ts';
import { INDICATOR } from './framing.ts';

type Text = Phaser.GameObjects.Text;
type Graphics = Phaser.GameObjects.Graphics;
type Camera = Phaser.Cameras.Scene2D.Camera;

/** What the first run teaches at each moment. */
export type Lesson = 'hold' | 'release';

export interface HudState {
  readonly simulation: Simulation;
  readonly balance: Balance;
  readonly camera: Camera;
  readonly device: InputDevice;
  readonly lesson: Lesson | undefined;
  /** False behind the menus. */
  readonly visible: boolean;
}

const POPUPS: Record<
  Exclude<LandingKind, 'hopped'>,
  { text: (points: number) => string; color: number }
> = {
  landed: { text: TEXTS.landed, color: COLORS.white },
  perfect: { text: TEXTS.perfect, color: COLORS.yellow },
  rescued: { text: TEXTS.rescued, color: COLORS.green },
};

const POPUP_SECONDS = 0.9;
const NEWS_SECONDS = 2.4;
const TOC_SECONDS = 0.55;
const WIND_LEVELS = 3;
/** Height of the character with its hair, and size of the score that it can go behind. */
const CHARACTER_HEIGHT = 125;
const SCORE_HALF_WIDTH = 170;
const PAUSE_RADIUS = 34;

function effectsOf(platform: Platform): EffectKind[] {
  const kinds: EffectKind[] = [];
  if (platform.wind !== 0) kinds.push('wind');
  if (platform.icy) kinds.push('ice');
  if (platform.rain) kinds.push('rain');
  if (platform.moveRange > 0) kinds.push('moving');
  return kinds;
}

/** Texts and indicators over the game, in screen coordinates. */
export class Hud {
  /** Score, multiplier and conditions, which fade together. */
  readonly #graphics: Graphics;
  readonly #lessonGraphics: Graphics;
  readonly #pauseGraphics: Graphics;
  readonly #points: Text;
  readonly #multiplier: Text;
  /** The tags of the current conditions: two at most, or four when they are forced. */
  readonly #tags: Text[];
  readonly #message: Text;
  readonly #popup: Text;
  readonly #rescue: Text;
  readonly #toc: Text;

  #scale = 1;
  #width = 0;
  #pillY = 0;
  #tagsY = 0;
  #messageY = 0;
  #newsY = 0;
  #pause = { x: 0, y: 0, radius: 0 };
  #scoreAlpha = 1;
  #popupTime = 0;
  #popupX = 0;
  #popupY = 0;
  #tocTime = 0;
  #time = 0;
  /** Effects already explained in this run. */
  readonly #seen = new Set<EffectKind>();
  #news = '';
  #newsTime = 0;
  #platform: Platform | undefined;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    const graphics = () => {
      const g = scene.add.graphics();
      layer.add(g);
      return g;
    };
    const text = (originY: number, content = '', color: number = COLORS.white) => {
      const object = scene.add.text(0, 0, content, {
        fontFamily: FONT,
        fontStyle: '800',
        align: 'center',
        color: cssColor(color),
      });
      layer.add(object.setOrigin(0.5, originY));
      return object;
    };
    this.#graphics = graphics();
    this.#points = text(0);
    this.#multiplier = text(0.5);
    this.#tags = [text(0.5), text(0.5), text(0.5), text(0.5)];
    this.#lessonGraphics = graphics();
    this.#message = text(0.5);
    this.#popup = text(1);
    this.#rescue = text(1, TEXTS.pressOnGreen);
    this.#toc = text(0.5, TEXTS.nailed, COLORS.yellow).setAngle(-10);
    this.#pauseGraphics = graphics();
  }

  reset(): void {
    this.#seen.clear();
    this.#news = '';
    this.#newsTime = 0;
    this.#popupTime = 0;
    this.#tocTime = 0;
    this.#platform = undefined;
  }

  layout(width: number, height: number, scale: number, insets: Insets): void {
    this.#scale = scale;
    this.#width = width;
    const navy = cssColor(COLORS.navy);
    this.#points
      .setFontSize(84 * scale)
      .setPosition(width / 2, insets.top + 6 * scale)
      .setStroke(navy, 14 * scale);
    this.#pillY = insets.top + 128 * scale;
    this.#multiplier.setFontSize(30 * scale);
    this.#tagsY = insets.top + 182 * scale;
    for (const tag of this.#tags) tag.setFontSize(23 * scale);
    this.#message.setFontSize(44 * scale).setStroke(navy, 11 * scale);
    this.#messageY = Math.max(height * 0.25, insets.top + 268 * scale);
    // Low screens have no room above the character.
    this.#newsY = width > height ? height - insets.bottom - 40 * scale : this.#messageY;
    this.#popup.setFontSize(46 * scale).setStroke(navy, 11 * scale);
    this.#rescue.setFontSize(34 * scale).setStroke(navy, 10 * scale);
    this.#toc.setFontSize(68 * scale).setStroke(navy, 15 * scale);

    const radius = PAUSE_RADIUS * scale;
    const x = insets.left + radius + 18 * scale;
    const y = insets.top + radius + 18 * scale;
    this.#pause = { x, y, radius };
    const g = this.#pauseGraphics.clear();
    g.fillStyle(COLORS.outline).fillCircle(x, y, radius + 3 * scale);
    g.fillStyle(COLORS.navy).fillCircle(x, y, radius);
    g.fillStyle(COLORS.white);
    for (const side of [-1, 1]) {
      g.fillRoundedRect(x + (side * 10 - 5) * scale, y - 14 * scale, 10 * scale, 28 * scale, 4);
    }
  }

  /** A bit bigger than its drawing, for thumbs. */
  isOverPause(x: number, y: number): boolean {
    return Math.hypot(x - this.#pause.x, y - this.#pause.y) < this.#pause.radius * 1.35;
  }

  /** Shows the points of a landing, at a position of the world. */
  showLanding(kind: Exclude<LandingKind, 'hopped'>, gained: number, x: number, y: number): void {
    const { text, color } = POPUPS[kind];
    this.#popup.setText(text(gained)).setColor(cssColor(color));
    this.#popupTime = POPUP_SECONDS;
    this.#popupX = x;
    this.#popupY = y;
  }

  showNail(): void {
    this.#tocTime = TOC_SECONDS;
  }

  /** With 0 seconds everything stays still, behind the pause. */
  update(state: HudState, deltaSeconds: number): void {
    const { simulation, balance, camera, visible } = state;
    const { phase, score, nextPlatform } = simulation;
    const playing = visible && phase !== 'gameOver';
    this.#time += deltaSeconds;
    this.#graphics.clear();
    this.#lessonGraphics.clear();
    this.#pauseGraphics.setVisible(playing);
    this.#points.setVisible(playing).setText(String(score.points));
    this.#multiplier.setVisible(playing);

    this.#fadeScore(simulation, camera, deltaSeconds);
    if (playing) this.#drawMultiplier(simulation, balance);
    this.#drawTags(playing ? nextPlatform : undefined, balance);
    this.#updatePopup(camera, visible, deltaSeconds);
    this.#updateRescue(simulation, camera, visible, deltaSeconds);
    // It waits for the points of the last landing, and never covers a rescue.
    const free = phase !== 'nailed' && phase !== 'rescuing' && this.#popupTime === 0;
    this.#updateNews(nextPlatform, free ? deltaSeconds : 0);
    this.#updateMessage(state, playing && free);
  }

  #updateMessage({ lesson, device, simulation }: HudState, visible: boolean): void {
    const text = this.#message;
    const news = this.#newsTime > 0 ? this.#news : '';
    const lessonText = lesson && (lesson === 'hold' ? TEXTS.hold : TEXTS.release);
    const content = visible ? (lessonText ?? news) : '';
    text.setVisible(content !== '');
    if (content === '') return;
    if (text.text !== content) {
      text.setText(content);
      text.setColor(cssColor(lesson === 'release' ? COLORS.green : COLORS.white));
      // Long explanations fit in narrow screens.
      text.setScale(Math.min(1, (this.#width * 0.94) / text.width));
    }
    const y = this.#newsY;
    // At the bottom it grows upwards.
    text.setOrigin(0.5, y === this.#messageY ? 0.5 : 1).setPosition(this.#width / 2, y);
    if (lesson) {
      const held = simulation.phase === 'charging' && lesson === 'hold';
      const below = y === this.#messageY;
      this.#drawDevice(device, y + (below ? 78 : -112) * this.#scale, held);
    }
  }

  /** The button of the device in use, going down and up. */
  #drawDevice(device: InputDevice, y: number, held: boolean): void {
    const g = this.#lessonGraphics;
    const s = this.#scale;
    const x = this.#width / 2;
    const down = held || (this.#time * 0.9) % 1 > 0.45;
    const color = down ? COLORS.yellow : COLORS.white;
    const drop = (down ? 5 : 0) * s;
    g.fillStyle(COLORS.navy);
    switch (device) {
      case 'keyboard':
        g.fillRoundedRect(x - 105 * s, y - 26 * s, 210 * s, 60 * s, 14 * s);
        g.fillStyle(color).fillRoundedRect(x - 98 * s, y - 20 * s + drop, 196 * s, 40 * s, 9 * s);
        g.lineStyle(5 * s, COLORS.navy);
        g.lineBetween(x - 34 * s, y + 6 * s + drop, x + 34 * s, y + 6 * s + drop);
        g.lineBetween(x - 34 * s, y + 7 * s + drop, x - 34 * s, y - 4 * s + drop);
        g.lineBetween(x + 34 * s, y + 7 * s + drop, x + 34 * s, y - 4 * s + drop);
        break;
      case 'mouse':
        g.fillRoundedRect(x - 32 * s, y - 38 * s, 64 * s, 92 * s, 32 * s);
        g.fillStyle(COLORS.white).fillRoundedRect(x - 25 * s, y - 31 * s, 50 * s, 78 * s, 25 * s);
        if (down) {
          const corners = { tl: 25 * s, tr: 0, bl: 0, br: 0 };
          g.fillStyle(color).fillRoundedRect(x - 25 * s, y - 31 * s, 25 * s, 34 * s, corners);
        }
        g.lineStyle(5 * s, COLORS.navy);
        g.lineBetween(x - 25 * s, y + 4 * s, x + 25 * s, y + 4 * s);
        g.lineBetween(x, y - 31 * s, x, y + 4 * s);
        break;
      case 'gamepad': {
        g.fillCircle(x, y + 6 * s, 38 * s);
        g.fillStyle(color).fillCircle(x, y + drop, 31 * s);
        // The letter A.
        g.lineStyle(6 * s, COLORS.navy);
        g.lineBetween(x - 12 * s, y + 14 * s + drop, x, y - 15 * s + drop);
        g.lineBetween(x + 12 * s, y + 14 * s + drop, x, y - 15 * s + drop);
        g.lineBetween(x - 7 * s, y + 5 * s + drop, x + 7 * s, y + 5 * s + drop);
        break;
      }
      case 'touch':
        // A finger over the screen, and a wave when it touches.
        if (down) g.lineStyle(6 * s, COLORS.yellow).strokeCircle(x, y - 6 * s, 40 * s);
        g.fillRoundedRect(x - 25 * s, y - 32 * s + drop, 50 * s, 100 * s, 25 * s);
        g.fillStyle(COLORS.white);
        g.fillRoundedRect(x - 18 * s, y - 25 * s + drop, 36 * s, 86 * s, 18 * s);
        g.fillStyle(0xffd3e0).fillRoundedRect(
          x - 11 * s,
          y - 19 * s + drop,
          22 * s,
          24 * s,
          11 * s,
        );
        break;
    }
  }

  /** Very high jumps go behind the score, which lets the character be seen. */
  #fadeScore(simulation: Simulation, camera: Camera, deltaSeconds: number): void {
    const { x, y } = simulation.position;
    const head = toScreen(camera, x, y - CHARACTER_HEIGHT);
    const hasTags = effectsOf(simulation.nextPlatform).length > 0;
    const bottom = hasTags ? this.#tagsY : this.#pillY;
    const covered =
      simulation.phase === 'flying' &&
      Math.abs(head.x - this.#width / 2) < SCORE_HALF_WIDTH * this.#scale &&
      head.y < bottom + 24 * this.#scale;
    const amount = 1 - Math.exp(-14 * deltaSeconds);
    this.#scoreAlpha += ((covered ? 0.25 : 1) - this.#scoreAlpha) * amount;
    for (const object of [this.#points, this.#multiplier, this.#graphics, ...this.#tags]) {
      object.setAlpha(this.#scoreAlpha);
    }
  }

  /** The multiplier, and one dot for each perfect landing towards the next one. */
  #drawMultiplier(simulation: Simulation, balance: Balance): void {
    const { multiplier, streak } = simulation.score;
    const s = this.#scale;
    const total = balance.perfectsPerMultiplier;
    const filled = multiplier >= balance.maxMultiplier ? total : streak % total;
    const width = (94 + total * 24) * s;
    const left = (this.#width - width) / 2;
    const y = this.#pillY;
    const g = this.#graphics;
    g.fillStyle(COLORS.pink).fillRoundedRect(left, y - 22 * s, width, 44 * s, 22 * s);
    this.#multiplier.setText(`x${multiplier}`).setPosition(left + 42 * s, y);
    for (let i = 0; i < total; i++) {
      const x = left + (86 + i * 24) * s;
      // Full or hollow: not only another color.
      g.fillStyle(COLORS.white).fillCircle(x, y, 8 * s);
      if (i >= filled) g.fillStyle(COLORS.pinkDark).fillCircle(x, y, 5 * s);
    }
  }

  /** The conditions of the next jump, side by side. */
  #drawTags(platform: Platform | undefined, balance: Balance): void {
    const kinds = platform ? effectsOf(platform) : [];
    const s = this.#scale;
    const wind = (platform?.wind ?? 0) / Math.max(1, balance.maxWind);
    const strength = Math.min(1, Math.abs(wind));
    const level = Math.max(1, Math.ceil(strength * WIND_LEVELS));
    const icon = (kind: EffectKind) => (kind === 'wind' ? 46 + 40 * strength : 30) * s;
    const padding = 18 * s;
    const gap = 10 * s;

    let total = -gap;
    this.#tags.forEach((tag, i) => {
      const kind = kinds[i];
      tag.setVisible(kind !== undefined);
      if (!kind) return;
      tag.setText(kind === 'wind' ? TEXTS.wind(level, WIND_LEVELS) : TEXTS.effects[kind]);
      total += icon(kind) + tag.width + padding * 2.4 + gap;
    });

    const g = this.#graphics;
    const y = this.#tagsY;
    let x = (this.#width - total) / 2;
    this.#tags.forEach((tag, i) => {
      const kind = kinds[i];
      if (!kind) return;
      const iconWidth = icon(kind);
      const width = iconWidth + tag.width + padding * 2.4;
      // The light edge separates it from the night skies.
      g.fillStyle(COLORS.outline);
      g.fillRoundedRect(x - 3 * s, y - 24 * s, width + 6 * s, 48 * s, 24 * s);
      g.fillStyle(COLORS.navy).fillRoundedRect(x, y - 21 * s, width, 42 * s, 21 * s);
      const center = x + padding + iconWidth / 2;
      if (kind === 'wind') this.#drawArrow(center, y, iconWidth, Math.sign(wind));
      else this.#drawIcon(kind, center, y);
      tag.setPosition(x + width - padding - tag.width / 2, y);
      x += width + gap;
    });
  }

  /** The longer the arrow, the stronger the wind. */
  #drawArrow(x: number, y: number, width: number, direction: number): void {
    const s = this.#scale;
    const g = this.#graphics;
    const tip = x + (width / 2) * direction;
    const neck = tip - 18 * s * direction;
    g.lineStyle(8 * s, COLORS.yellow).lineBetween(x - (width / 2) * direction, y, neck, y);
    g.fillStyle(COLORS.yellow).fillTriangle(tip, y, neck, y - 13 * s, neck, y + 13 * s);
  }

  #drawIcon(kind: Exclude<EffectKind, 'wind'>, x: number, y: number): void {
    const s = this.#scale;
    const g = this.#graphics;
    if (kind === 'ice') {
      g.lineStyle(4 * s, COLORS.ice);
      for (const [dx, dy] of [
        [0, 13],
        [11, 6.5],
        [11, -6.5],
      ] as const) {
        g.lineBetween(x - dx * s, y - dy * s, x + dx * s, y + dy * s);
      }
    } else if (kind === 'rain') {
      g.fillStyle(COLORS.ice).fillCircle(x, y + 4 * s, 8 * s);
      g.fillTriangle(x - 7 * s, y + s, x + 7 * s, y + s, x, y - 14 * s);
    } else {
      g.fillStyle(COLORS.yellow);
      for (const side of [-1, 1]) {
        const tip = x + side * 14 * s;
        const base = x + side * 3 * s;
        g.fillTriangle(tip, y, base, y - 10 * s, base, y + 10 * s);
      }
    }
  }

  #updatePopup(camera: Camera, visible: boolean, deltaSeconds: number): void {
    this.#popupTime = Math.max(0, this.#popupTime - deltaSeconds);
    const left = this.#popupTime / POPUP_SECONDS;
    this.#popup.setVisible(visible && left > 0);
    if (left === 0) return;
    // Follow the world while the camera moves, and rise at the same time.
    const { x, y } = toScreen(camera, this.#popupX, this.#popupY);
    this.#popup.setAlpha(Math.min(1, left * 2.5));
    // It starts above the pole, and never covers the conditions.
    this.#popup.setPosition(
      this.#keepInside(x, this.#popup.width),
      Math.max(
        this.#tagsY + 84 * this.#scale,
        y - 175 * camera.zoom - 50 * (1 - left) * this.#scale,
      ),
    );
  }

  /** What to do, over the bar, and the sound of the hit written on the wall. */
  #updateRescue(
    simulation: Simulation,
    camera: Camera,
    visible: boolean,
    deltaSeconds: number,
  ): void {
    const { phase, nail, nextPlatform } = simulation;
    this.#tocTime = Math.max(0, this.#tocTime - deltaSeconds);
    const nailed = visible && phase === 'nailed' && nail !== undefined;
    this.#rescue.setVisible(nailed);
    this.#toc.setVisible(nailed && this.#tocTime > 0);
    if (!nailed) return;
    const bar = toScreen(camera, nail.x, nextPlatform.top - INDICATOR.above - 24);
    this.#rescue.setPosition(this.#keepInside(bar.x, this.#rescue.width), bar.y);

    const age = TOC_SECONDS - this.#tocTime;
    const pop = Math.min(1, age / 0.1);
    const wall = toScreen(camera, nail.x + 70, nail.y + 62);
    this.#toc
      .setScale(0.5 + 0.5 * pop + 0.25 * Math.sin(pop * Math.PI))
      .setAlpha(Math.min(1, this.#tocTime / 0.15))
      .setPosition(this.#keepInside(wall.x, this.#toc.width), wall.y);
  }

  #keepInside(x: number, width: number): number {
    const margin = width / 2 + 8 * this.#scale;
    return Math.min(this.#width - margin, Math.max(margin, x));
  }

  /** Explains each effect the first time it appears. */
  #updateNews(next: Platform, deltaSeconds: number): void {
    this.#newsTime = Math.max(0, this.#newsTime - deltaSeconds);
    if (this.#platform === next) return;
    this.#platform = next;
    const fresh = effectsOf(next).filter((kind) => !this.#seen.has(kind));
    if (fresh.length === 0) return;
    for (const kind of fresh) this.#seen.add(kind);
    this.#news = fresh.map((kind) => TEXTS.newEffects[kind]).join('\n');
    this.#newsTime = NEWS_SECONDS;
  }
}

function toScreen(camera: Camera, x: number, y: number): { x: number; y: number } {
  const { width, height, zoom } = camera;
  return {
    x: (x - camera.scrollX - width / 2) * zoom + width / 2,
    y: (y - camera.scrollY - height / 2) * zoom + height / 2,
  };
}
