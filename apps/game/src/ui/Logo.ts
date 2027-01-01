import Phaser from 'phaser';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import { COLORS, cssColor } from '../view/colors.ts';
import { TEXTS } from '../config/texts.ts';
import type { Menu } from './Menu.ts';

const STEEL = 0xa9bacb;
const STEEL_DARK = 0x8396ab;
/** The letter that is a nail. */
const NAIL = 'I';

/** Seconds since it appears. */
const LETTER_DELAY = 0.06;
const LETTER_SECONDS = 0.5;
const NAIL_STARTS = 0.62;
const NAIL_LANDS = 0.8;
/** Then, from time to time, the nail comes out and goes in again. */
const PERIOD = 6;
const LOOSE_SECONDS = 0.75;
const HIT_SECONDS = 0.07;
/** A moment when everything is in its place, to stay there with less motion. */
const STILL_TIME = NAIL_LANDS + PERIOD / 2;

interface Piece {
  /** Middle, from the center of the title. */
  readonly x: number;
  readonly width: number;
  /** Outline and fill. Undefined for the nail. */
  readonly texts: readonly Phaser.GameObjects.Text[];
}

/** The title of the game. The nail is hammered between the other letters. */
export class Logo {
  #time = 0;

  /** Its letters will fall again. */
  restart(): void {
    this.#time = 0;
  }

  /** Not wider than `maxWidth`. */
  build(menu: Menu, centerX: number, centerY: number, wanted: number, maxWidth: number): void {
    const letters = [...TEXTS.title];
    // Measured once with the wanted size, to know the real one.
    const measure = (size: number): number[] =>
      letters.map((letter) => {
        if (letter === NAIL) return size * 0.5;
        const text = menu.text(0, 0, letter, { size });
        const width = menu.fit(text, Infinity) + size * 0.05;
        text.setVisible(false);
        return width;
      });
    const total = (widths: number[]) => widths.reduce((sum, width) => sum + width, 0);
    const wantedWidth = total(measure(wanted));
    const size = wanted * Math.min(1, maxWidth / wantedWidth);
    const widths = measure(size);

    let left = -total(widths) / 2;
    const places = widths.map((width) => {
      const x = left + width / 2;
      left += width;
      return { x, width };
    });
    // Every outline goes before every fill, so no letter covers another one.
    const outlines = letters.map((letter) => {
      if (letter === NAIL) return undefined;
      const text = menu.text(0, 0, letter, { size, stroke: size * 0.19, color: COLORS.navy });
      const depth = size * 0.075 * (text.style.strokeThickness / (size * 0.19));
      return text.setShadow(0, depth, cssColor(COLORS.navy), 0, true, true);
    });
    const pieces = letters.map((letter, i): Piece => {
      const outline = outlines[i];
      const place = places[i] ?? { x: 0, width: 0 };
      return {
        ...place,
        texts: outline ? [outline, menu.text(0, 0, letter, { size })] : [],
      };
    });
    const nailX = pieces.find(({ texts }) => texts.length === 0)?.x ?? 0;

    const place = (g: Phaser.GameObjects.Graphics | undefined) => {
      pieces.forEach((piece, i) => {
        const x = centerX + piece.x;
        if (piece.texts.length === 0) {
          if (g) this.#drawNail(g, x, centerY, size);
          return;
        }
        const distance = Math.abs(piece.x - nailX) / size;
        const y = centerY + this.#letterY(i, distance, size);
        for (const text of piece.texts) menu.moveText(text, x, y);
      });
    };
    place(undefined);
    menu.animate((g, deltaSeconds) => {
      this.#time = ACCESSIBILITY.reduceMotion ? STILL_TIME : this.#time + deltaSeconds;
      place(g);
    });
  }

  #letterY(index: number, distance: number, size: number): number {
    const fall = Phaser.Math.Clamp((this.#time - index * LETTER_DELAY) / LETTER_SECONDS, 0, 1);
    const above = (1 - Phaser.Math.Easing.Bounce.Out(fall)) * -size * 3;
    // The closest letters jump first.
    const since = this.#sinceHit() - distance * 0.035;
    const hop = since > 0 && since < 0.3 ? Math.sin((since / 0.3) * Math.PI) : 0;
    const float = Math.sin(this.#time * 2.2 - index * 0.7) * size * 0.012;
    return above + float - (hop * size * 0.11) / (1 + distance * 0.35);
  }

  /** Seconds since the last time that the nail went in. */
  #sinceHit(): number {
    const time = this.#time - NAIL_LANDS;
    return time < 0 ? -1 : time % PERIOD;
  }

  #drawNail(g: Phaser.GameObjects.Graphics, x: number, centerY: number, size: number): void {
    if (this.#time < NAIL_STARTS) return;
    let y = 0;
    let angle = 0;
    const since = this.#sinceHit();
    if (since < 0) {
      const t = (this.#time - NAIL_STARTS) / (NAIL_LANDS - NAIL_STARTS);
      y = -(1 - t * t) * size * 3;
    } else {
      // The hit leaves it trembling.
      angle = Math.sin(since * 55) * 0.09 * Math.exp(-9 * since);
      const left = PERIOD - since;
      if (left < HIT_SECONDS) {
        y = -0.24 * size * (left / HIT_SECONDS);
      } else if (left < HIT_SECONDS + LOOSE_SECONDS) {
        const t = 1 - (left - HIT_SECONDS) / LOOSE_SECONDS;
        y = -0.24 * size * t * t;
        angle = Math.sin(t * 26) * 0.07 * t;
      }
    }
    g.save();
    g.translateCanvas(x, centerY + y + size * 0.36);
    g.rotateCanvas(angle);
    // The origin is where the letters stand.
    g.translateCanvas(0, -size * 0.36);
    const grow = size * 0.095;
    g.save();
    g.translateCanvas(0, size * 0.075);
    drawPieces(g, size, grow, COLORS.navy, COLORS.navy, COLORS.navy);
    g.restore();
    drawPieces(g, size, grow, COLORS.navy, COLORS.navy, COLORS.navy);
    drawPieces(g, size, 0, COLORS.red, STEEL, STEEL_DARK);
    g.restore();
  }
}

function drawPieces(
  g: Phaser.GameObjects.Graphics,
  size: number,
  grow: number,
  head: number,
  steel: number,
  shadow: number,
): void {
  const half = size * 0.095 + grow;
  const top = -size * 0.3;
  const waist = size * 0.16;
  const tip = size * 0.37 + grow * 1.7;
  g.fillStyle(steel).fillRect(-half, top, half * 2, waist - top + 0.5);
  g.fillTriangle(-half, waist, half, waist, 0, tip);
  g.fillStyle(shadow).fillRect(-half, top, half * 0.8, waist - top + 0.5);
  g.fillTriangle(-half, waist, -half * 0.2, waist, 0, tip);
  const headHalf = size * 0.21 + grow;
  const headTop = -size * 0.36 - grow;
  const headHeight = size * 0.15 + grow * 2;
  g.fillStyle(head);
  g.fillRoundedRect(-headHalf, headTop, headHalf * 2, headHeight, Math.min(headHeight / 2, 20));
}
