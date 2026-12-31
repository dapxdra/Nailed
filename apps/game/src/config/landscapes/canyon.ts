import { mixColors } from '../../view/colors.ts';
import type { Landscape } from './Landscape.ts';
import { drawGround } from './scenery.ts';

const SKY = 0xffd39a;
const NAILABLE = 0xeba063;
const HARD = 0x7a2b2a;

/** Flat-topped mountains: where each one starts, its height and its width. */
type Mesa = readonly [x: number, height: number, width: number];

function mesaLine(period: number, y: number, mesas: readonly Mesa[]): [number, number][] {
  const line: [number, number][] = [[0, y]];
  for (const [x, height, width] of mesas) {
    // A step in the middle of each side.
    line.push([x, y], [x + 26, y - height * 0.45], [x + 44, y - height * 0.45]);
    line.push([x + 58, y - height], [x + width - 58, y - height]);
    line.push([x + width - 44, y - height * 0.55], [x + width - 24, y - height * 0.55]);
    line.push([x + width, y]);
  }
  line.push([period, y]);
  return line;
}

export const CANYON: Landscape = {
  id: 'canyon',
  name: 'Cañón',
  sky: SKY,
  light: {
    x: 0.7,
    y: -210,
    draw: (g) => {
      g.fillStyle(0xfff0cf).fillCircle(0, 0, 92);
    },
  },
  layers: [
    {
      parallax: 0.05,
      drift: 0,
      period: 1600,
      draw(g, period) {
        const mesas: Mesa[] = [
          [60, 190, 330],
          [520, 130, 250],
          [900, 230, 380],
          [1370, 150, 210],
        ];
        drawGround(g, mesaLine(period, 40, mesas), 0xfcc088);
      },
    },
    {
      parallax: 0.14,
      drift: 0,
      period: 1600,
      draw(g, period) {
        const mesas: Mesa[] = [
          [220, 210, 260],
          [700, 150, 330],
          [1230, 240, 280],
        ];
        drawGround(g, mesaLine(period, 110, mesas), 0xf5a97e);
      },
    },
    {
      parallax: 0.32,
      drift: 0,
      period: 1600,
      draw(g, period) {
        const mesas: Mesa[] = [
          [40, 90, 300],
          [560, 130, 240],
          [1050, 80, 420],
        ];
        drawGround(g, mesaLine(period, 220, mesas), 0xdf8468);
        g.fillStyle(mixColors(0xdf8468, HARD, 0.35));
        for (const [x, size] of [
          [450, 44],
          [930, 58],
          [1530, 40],
        ] as const) {
          // Cactus.
          g.fillRoundedRect(
            x - size * 0.14,
            224 - size * 1.5,
            size * 0.28,
            size * 1.6,
            size * 0.14,
          );
          g.fillRoundedRect(x - size * 0.5, 224 - size * 1.05, size * 0.2, size * 0.5, size * 0.1);
          g.fillRoundedRect(x - size * 0.5, 224 - size * 0.72, size * 0.5, size * 0.2, size * 0.1);
          g.fillRoundedRect(x + size * 0.32, 224 - size * 1.25, size * 0.2, size * 0.5, size * 0.1);
          g.fillRoundedRect(x, 224 - size * 0.92, size * 0.5, size * 0.2, size * 0.1);
        }
      },
    },
  ],
  surface: 0xffe2b0,
  nailable: NAILABLE,
  hard: HARD,
  drawMaterial(g, width, nailDepth, rng) {
    // Layers of rock.
    for (let y = 40; y < 900; y += rng.int(26, 48)) {
      const height = rng.int(5, 9);
      if (y < nailDepth && y + height > nailDepth - 8) continue;
      const soft = y < nailDepth;
      g.fillStyle(mixColors(soft ? NAILABLE : HARD, soft ? HARD : 0x000000, soft ? 0.2 : 0.2));
      const left = rng.next() < 0.5;
      const length = width * rng.range(0.35, 0.75);
      g.fillRect(left ? 0 : width - length, y, length, height);
    }
  },
  weather: 0xb4532f,
  dust: 0xffe9c9,
  music: {
    tempo: 96,
    root: 146.83,
    chords: [
      [0, 3, 7],
      [-2, 2, 5],
      [-4, 0, 3],
      [-5, -1, 2],
    ],
    melody: [12, null, null, 10, 12, null, 15, null, 14, null, 12, 10, null, 7, null, null],
    wave: 'sawtooth',
  },
};
