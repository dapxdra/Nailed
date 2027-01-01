import type Phaser from 'phaser';
import type { Box } from './Menu.ts';

const PIECES = [0xff3d7f, 0xffe14d, 0x3ddc84, 0xffffff, 0x7b61d9];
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
    g.fillStyle(PIECES[i % PIECES.length] ?? 0xffffff, Math.sin(t * Math.PI));
    g.fillRect(x, top + 14 + t * (height - 34), 10, 3 + 8 * turn);
  }
}
