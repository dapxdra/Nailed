import { mixColors } from '../../view/colors.ts';
import type { Graphics, Landscape } from './Landscape.ts';
import { drawCloud, drawHills, hillHeight, type Wave } from './scenery.ts';

const SURFACE = 0x4fa84a;
const NAILABLE = 0xd9a066;
const HARD = 0x8a5430;
const FAR = 0xb7e4d3;
const MIDDLE = 0x96d6ae;
const NEAR = 0x79c792;

function drawTree(g: Graphics, x: number, y: number, size: number, leaf: number): void {
  g.fillStyle(mixColors(leaf, HARD, 0.45));
  g.fillRect(x - size * 0.08, y - size * 0.7, size * 0.16, size * 0.8);
  g.fillStyle(leaf);
  g.fillCircle(x - size * 0.32, y - size * 0.85, size * 0.36);
  g.fillCircle(x + size * 0.34, y - size * 0.82, size * 0.34);
  g.fillCircle(x, y - size * 1.2, size * 0.46);
}

const FAR_WAVES: Wave[] = [
  [58, 3, 0.4],
  [20, 7, 2],
];
const MIDDLE_WAVES: Wave[] = [
  [38, 2, 1.1],
  [15, 5, 0.2],
];
const NEAR_WAVES: Wave[] = [
  [30, 3, 3.4],
  [12, 7, 1.4],
];

export const MEADOW: Landscape = {
  id: 'meadow',
  name: 'Pradera',
  sky: 0x8fd8f2,
  light: {
    x: 0.76,
    y: -300,
    draw: (g) => {
      g.fillStyle(0xffe27a).fillCircle(0, 0, 66);
    },
  },
  layers: [
    {
      parallax: 0.02,
      drift: 7,
      period: 1700,
      draw(g) {
        drawCloud(g, 220, -470, 46, 0xffffff);
        drawCloud(g, 760, -330, 30, 0xffffff);
        drawCloud(g, 1180, -560, 60, 0xffffff);
        drawCloud(g, 1500, -290, 26, 0xffffff);
      },
    },
    {
      parallax: 0.07,
      drift: 0,
      period: 1600,
      draw: (g, period) => drawHills(g, period, FAR, -20, FAR_WAVES),
    },
    {
      parallax: 0.16,
      drift: 0,
      period: 1600,
      draw(g, period) {
        for (const x of [90, 330, 392, 760, 1010, 1090, 1330, 1540]) {
          const y = 80 - hillHeight(x, period, MIDDLE_WAVES);
          drawTree(g, x, y + 6, 58 + ((x * 13) % 30), mixColors(MIDDLE, SURFACE, 0.35));
        }
        drawHills(g, period, MIDDLE, 80, MIDDLE_WAVES);
      },
    },
    {
      parallax: 0.34,
      drift: 0,
      period: 1600,
      draw(g, period) {
        for (let x = 30; x < period; x += 74) {
          const y = 196 - hillHeight(x, period, NEAR_WAVES);
          g.fillStyle(NEAR).fillCircle(x, y + 10, 30 + ((x * 11) % 22));
        }
        drawHills(g, period, NEAR, 196, NEAR_WAVES);
      },
    },
  ],
  surface: SURFACE,
  nailable: NAILABLE,
  hard: HARD,
  drawMaterial(g, width, nailDepth, rng) {
    // Drops of grass over the earth, and stones.
    const count = Math.max(3, Math.round(width / 24));
    const step = width / count;
    g.fillStyle(SURFACE);
    for (let i = 0; i < count; i++) {
      const length = 8 + ((i * 7) % 3) * 6;
      g.fillRoundedRect(i * step + 2, 8, step - 4, 10 + length, Math.min(9, step / 2 - 2));
    }
    for (let y = 56; y < 900; y += rng.int(44, 80)) {
      const soft = y < nailDepth;
      const size = rng.range(7, 14);
      if (soft && y + size > nailDepth - 8) continue;
      g.fillStyle(soft ? mixColors(NAILABLE, HARD, 0.28) : mixColors(HARD, 0x000000, 0.18));
      g.fillEllipse(rng.range(20, width - 20), y, size * 2, size * 1.2);
    }
  },
  weather: 0x2f6d9c,
  dust: 0xf3e3c3,
  music: {
    tempo: 104,
    root: 130.81,
    chords: [
      [0, 4, 7],
      [9, 12, 16],
      [5, 9, 12],
      [7, 11, 14],
    ],
    melody: [12, null, 16, 19, null, 16, 14, null, 12, null, 9, 12, 14, null, null, null],
    wave: 'triangle',
  },
};
