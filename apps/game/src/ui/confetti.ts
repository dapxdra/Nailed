import type Phaser from 'phaser';
import { COLORS } from '../view/colors.ts';
import type { Box } from './Menu.ts';

const PIECES = [COLORS.pink, COLORS.yellow, COLORS.green, COLORS.white, 0x7b61d9];
const COUNT = 26;

/** Paper that falls inside a box. Each piece goes at its own pace, always the same. */
export function drawConfetti(
  g: Phaser.GameObjects.Graphics,
  { x: left, y: top, width, height }: Box,
  time: number,
): void {
  for (let i = 0; i < COUNT; i++) {
    const t = (time * (0.16 + (i % 5) * 0.025) + i * 0.377) % 1;
    const x = left + 22 + ((i * 97) % (width - 44)) + Math.sin(time * 2 + i) * 8;
    const turn = Math.abs(Math.cos(time * 4 + i));
    g.fillStyle(PIECES[i % PIECES.length] ?? COLORS.white, Math.sin(t * Math.PI));
    g.fillRect(x, top + 14 + t * (height - 34), 10, 3 + 8 * turn);
  }
}
