import { mixColors } from '../../view/colors.ts';
import type { Graphics, Landscape } from './Landscape.ts';
import { drawCloud, drawHills, hillHeight, type Wave } from './scenery.ts';

const SKY = 0xa5dcc0;
const SURFACE = 0x7bd04f;
const NAILABLE = 0xa87b52;
const HARD = 0x4a3527;

const DEEP = 0x1f6148;
const FAR = mixColors(SKY, DEEP, 0.24);
const MIDDLE = mixColors(SKY, DEEP, 0.46);
const NEAR = mixColors(SKY, DEEP, 0.7);
const CLOUD = mixColors(SKY, 0x2d4a56, 0.42);
const CLOUD_DARK = mixColors(SKY, 0x2d4a56, 0.6);
const BOLT = 0xfffbd6;
const FLOWER = 0xffb13d;
/** The plants under the closest hill, darker and darker. */
const FLOOR = [0.82, 0.94, 1].map((amount) => mixColors(SKY, DEEP, amount));

/** One flash each time, far from the limit that is dangerous for sensitive people. */
const STORM_PERIOD = 6.5;
const FLASH_SECONDS = 0.55;
const CLOUD_BASE = -318;

/** Where each bolt falls, and how much it moves to the side at every bend. */
const BOLTS = [
  { x: 520, bends: [0, -34, 12, -22, 26, 4] },
  { x: 1690, bends: [0, 30, -8, 38, 6, 24] },
  { x: 1130, bends: [0, -22, 20, -30, -4, -26] },
] as const;

function drawBolt(g: Graphics, time: number): void {
  const now = time % STORM_PERIOD;
  if (now > FLASH_SECONDS) return;
  const bolt = BOLTS[Math.floor(time / STORM_PERIOD) % BOLTS.length] ?? BOLTS[0];
  // It appears at once and goes away slowly. Only the bolt shines, never the whole sky.
  const alpha = now < 0.05 ? now / 0.05 : (1 - (now - 0.05) / (FLASH_SECONDS - 0.05)) ** 1.4;
  const step = 58;
  const last = bolt.bends.length - 1;
  for (const [grow, strength] of [
    [9, 0.3],
    [0, 1],
  ] as const) {
    g.fillStyle(BOLT, alpha * strength).beginPath();
    bolt.bends.forEach((bend, i) => {
      const half = 9 * (1 - i / last) + grow;
      const x = bolt.x + bend - half;
      if (i === 0) g.moveTo(x, CLOUD_BASE);
      else g.lineTo(x, CLOUD_BASE + i * step);
    });
    for (let i = last; i >= 0; i--) {
      const half = 9 * (1 - i / last) + grow;
      g.lineTo(bolt.x + (bolt.bends[i] ?? 0) + half, CLOUD_BASE + i * step);
    }
    g.closePath();
    g.fillPath();
  }
}

/** A long leaf that starts at a point, with an angle, and falls by its weight. */
function drawLeaf(
  g: Graphics,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  droop: number,
): void {
  const steps = 7;
  const at = (t: number, side: number): [number, number] => {
    const half = side * width * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08));
    return [
      x + Math.cos(angle) * length * t - Math.sin(angle) * half,
      y + Math.sin(angle) * length * t + Math.cos(angle) * half + droop * t * t,
    ];
  };
  g.beginPath();
  g.moveTo(x, y);
  for (let i = 1; i <= steps; i++) g.lineTo(...at(i / steps, -0.5));
  for (let i = steps; i >= 1; i--) g.lineTo(...at(i / steps, 0.5));
  g.closePath();
  g.fillPath();
}

function drawPalm(g: Graphics, x: number, y: number, size: number, color: number): void {
  g.fillStyle(mixColors(color, HARD, 0.3));
  const lean = size * 0.16;
  const steps = 6;
  g.beginPath();
  g.moveTo(x - size * 0.06, y);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    g.lineTo(x + lean * t * t - size * (0.06 - 0.025 * t), y - size * t);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    g.lineTo(x + lean * t * t + size * (0.06 - 0.025 * t), y - size * t);
  }
  g.closePath();
  g.fillPath();
  g.fillStyle(color);
  for (const angle of [-3.1, -2.55, -1.95, -1.2, -0.6, -0.05]) {
    drawLeaf(g, x + lean, y - size, angle, size * 0.62, size * 0.15, size * 0.32);
  }
}

/** A tall tree with vines, over the rest of the jungle. */
function drawGiant(g: Graphics, x: number, y: number, size: number, color: number): void {
  g.fillStyle(mixColors(color, HARD, 0.2));
  g.fillRect(x - size * 0.05, y - size * 0.95, size * 0.1, size);
  g.fillTriangle(x - size * 0.13, y, x + size * 0.13, y, x, y - size * 0.35);
  g.fillStyle(color);
  for (const [dx, dy, radius] of [
    [-0.42, 0.88, 0.15],
    [-0.24, 1.02, 0.2],
    [0.02, 1.1, 0.24],
    [0.27, 1, 0.19],
    [0.44, 0.86, 0.14],
  ] as const) {
    g.fillCircle(x + dx * size, y - dy * size, radius * size);
  }
  g.fillEllipse(x, y - size * 0.88, size * 1.05, size * 0.24);
  for (const [dx, length] of [
    [-0.4, 0.3],
    [-0.27, 0.42],
    [0.2, 0.24],
    [0.36, 0.44],
  ] as const) {
    const width = Math.max(3, size * 0.018);
    g.fillRoundedRect(x + dx * size, y - size * 0.86, width, length * size, width / 2);
  }
}

const FAR_WAVES: Wave[] = [
  [30, 3, 0.7],
  [14, 8, 2.1],
];
const MIDDLE_WAVES: Wave[] = [
  [26, 2, 1.9],
  [12, 7, 0.4],
];
const NEAR_WAVES: Wave[] = [
  [24, 3, 2.6],
  [10, 8, 1.1],
];

export const JUNGLE: Landscape = {
  id: 'jungle',
  name: 'Selva',
  sky: SKY,
  layers: [
    {
      parallax: 0.02,
      drift: 11,
      period: 2200,
      draw(g) {
        for (const [x, y, size] of [
          [180, -640, 96],
          [760, -720, 110],
          [1330, -650, 90],
          [1880, -730, 116],
          [420, -480, 72],
          [1060, -500, 84],
          [1960, -490, 76],
          [820, -372, 60],
          [1420, -384, 66],
          [2090, -376, 58],
          [210, -390, 70],
        ] as const) {
          drawCloud(g, x, y, size, CLOUD);
        }
        for (const [x, y, size] of [
          [520, -350, 66],
          [1130, -346, 58],
          [1690, -352, 72],
        ] as const) {
          drawCloud(g, x, y, size, CLOUD_DARK);
        }
      },
      animate: drawBolt,
    },
    {
      parallax: 0.07,
      drift: 0,
      period: 1600,
      draw(g, period) {
        for (const [x, size] of [
          [150, 230],
          [470, 170],
          [820, 250],
          [1130, 180],
          [1430, 215],
        ] as const) {
          drawGiant(g, x, 34 - hillHeight(x, period, FAR_WAVES), size, FAR);
        }
        for (let x = 20; x < period; x += 80) {
          const y = 24 - hillHeight(x, period, FAR_WAVES);
          g.fillStyle(FAR).fillCircle(x, y + 8, 34 + ((x * 7) % 26));
        }
        drawHills(g, period, FAR, 24, FAR_WAVES);
      },
    },
    {
      parallax: 0.17,
      drift: 0,
      period: 1600,
      draw(g, period) {
        // Mist between the trees.
        drawHills(g, period, mixColors(FAR, 0xffffff, 0.22), 58, FAR_WAVES);
        for (const [x, size] of [
          [110, 150],
          [300, 120],
          [620, 165],
          [900, 125],
          [1010, 155],
          [1340, 140],
          [1500, 172],
        ] as const) {
          drawPalm(g, x, 128 - hillHeight(x, period, MIDDLE_WAVES), size, MIDDLE);
        }
        drawHills(g, period, MIDDLE, 118, MIDDLE_WAVES);
      },
    },
    {
      parallax: 0.35,
      drift: 0,
      period: 1600,
      draw(g, period) {
        for (let i = 0; i < 16; i++) {
          const x = 50 + i * 100;
          const y = 236 - hillHeight(x, period, NEAR_WAVES);
          const size = 74 + ((i * 37) % 44);
          g.fillStyle(i % 3 === 0 ? mixColors(NEAR, SURFACE, 0.25) : NEAR);
          for (const angle of [-2.75, -2.2, -1.57, -0.95, -0.4]) {
            drawLeaf(g, x, y + 14, angle, size, size * 0.3, size * 0.16);
          }
          if (i % 4 === 1) {
            g.fillStyle(FLOWER);
            for (const [dx, dy] of [
              [-8, 0],
              [8, 0],
              [0, -8],
              [0, 8],
            ] as const) {
              g.fillCircle(x + 46 + dx, y - 14 + dy, 7);
            }
            g.fillStyle(0xfff3c4).fillCircle(x + 46, y - 14, 5);
          }
        }
        drawHills(g, period, NEAR, 232, NEAR_WAVES);
        // More leaves below, for the tall screens.
        FLOOR.forEach((color, row) => {
          const ground = 345 + row * 120;
          g.fillStyle(color);
          for (let i = 0; i < 12; i++) {
            const x = 40 + ((i * 134 + row * 61) % 1530);
            for (const angle of [-2.6, -2.05, -1.57, -1.1, -0.55]) {
              drawLeaf(g, x, ground + 18, angle, 66 + ((i * 29) % 30), 22, 12);
            }
          }
          drawHills(g, period, color, ground, MIDDLE_WAVES);
        });
      },
    },
  ],
  surface: SURFACE,
  nailable: NAILABLE,
  hard: HARD,
  drawMaterial(g, width, nailDepth, rng) {
    // Bark, with its lines and some knots.
    for (let x = 16; x < width - 8; x += rng.int(18, 30)) {
      const top = rng.int(26, 44);
      const bottom = rng.int(nailDepth - 46, nailDepth - 12);
      g.fillStyle(mixColors(NAILABLE, HARD, 0.24));
      g.fillRoundedRect(x, top, 5, bottom - top, 2.5);
      g.fillStyle(mixColors(HARD, 0x000000, 0.24));
      for (let y = nailDepth + 14; y < 900;) {
        const length = rng.int(60, 150);
        g.fillRoundedRect(x, y, 5, length, 2.5);
        y += length + rng.int(16, 40);
      }
    }
    // Leaves over the edge, all of them pointing down.
    const count = Math.max(4, Math.round(width / 18));
    const step = width / count;
    for (let i = 0; i < count; i++) {
      const x = i * step;
      const length = 17 + ((i * 5) % 3) * 7;
      g.fillStyle(i % 2 === 0 ? SURFACE : mixColors(SURFACE, DEEP, 0.28));
      g.fillTriangle(x, 11, x + step, 11, x + step / 2, 14 + length);
    }
    // A vine, on the side that nobody hits.
    const x = width - 17;
    const length = rng.int(62, 96);
    g.fillStyle(mixColors(SURFACE, DEEP, 0.45)).fillRoundedRect(x - 2, 12, 4, length, 2);
    g.fillStyle(mixColors(SURFACE, DEEP, 0.12));
    for (let y = 32, side = 1; y < 12 + length; y += 15, side = -side) {
      g.fillEllipse(x + side * 6, y, 12, 8);
    }
  },
  weather: 0x24505f,
  dust: 0xe4f2c9,
  music: {
    tempo: 112,
    root: 110,
    chords: [
      [0, 3, 7],
      [5, 8, 12],
      [0, 3, 7],
      [7, 10, 14],
    ],
    melody: [12, 12, null, 15, null, 12, 10, null, 7, null, 10, 12, null, null, 10, null],
    wave: 'triangle',
  },
};
