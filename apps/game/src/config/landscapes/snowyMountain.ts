import { mixColors } from '../../view/colors.ts';
import type { Graphics, Landscape } from './Landscape.ts';
import { drawGround, drawHills, drawPine, hillHeight, type Wave } from './scenery.ts';

const SKY = 0x26336e;
const SNOW = 0xffffff;
const NAILABLE = 0xcdebff;
const HARD = 0x5b8fd0;

type Peak = readonly [x: number, height: number, halfWidth: number];

function drawPeaks(g: Graphics, y: number, peaks: readonly Peak[], rock: number, cap: number) {
  for (const [x, height, half] of peaks) {
    g.fillStyle(rock).fillTriangle(x - half, y, x + half, y, x, y - height);
    // Snow on the top third, with a broken edge.
    const w = half * 0.36;
    const base = y - height * 0.64;
    g.fillStyle(cap).beginPath();
    g.moveTo(x, y - height);
    g.lineTo(x + w, base);
    g.lineTo(x + w * 0.45, base - height * 0.07);
    g.lineTo(x + w * 0.05, base + height * 0.05);
    g.lineTo(x - w * 0.4, base - height * 0.06);
    g.lineTo(x - w, base);
    g.closePath();
    g.fillPath();
  }
}

/** A wavy band of light. */
function drawAurora(g: Graphics, period: number, y: number, height: number, color: number) {
  const waves: Wave[] = [
    [38, 2, 0.3],
    [16, 5, 1.7],
  ];
  g.fillStyle(color, 0.7).beginPath();
  for (let x = 0; x <= period; x += 25) {
    const top = y - hillHeight(x, period, waves);
    if (x === 0) g.moveTo(x, top);
    else g.lineTo(x, top);
  }
  for (let x = period; x >= 0; x -= 25) {
    g.lineTo(x, y + height - hillHeight(x + period * 0.04, period, waves) * 0.7);
  }
  g.closePath();
  g.fillPath();
}

const NEAR_WAVES: Wave[] = [
  [26, 2, 0.9],
  [12, 5, 2.2],
];

export const SNOWY_MOUNTAIN: Landscape = {
  id: 'snowyMountain',
  name: 'Montaña nevada',
  sky: SKY,
  layers: [
    {
      parallax: 0.01,
      drift: 3,
      period: 1600,
      draw(g, period) {
        g.fillStyle(0xe6edff);
        for (let i = 0; i < 46; i++) {
          g.fillCircle((i * 397) % period, -760 + ((i * 263) % 640), i % 5 === 0 ? 3.4 : 2);
        }
        drawAurora(g, period, -420, 84, 0x4fe3b0);
        drawAurora(g, period, -318, 52, 0x8f9bff);
      },
    },
    {
      parallax: 0.06,
      drift: 0,
      period: 1600,
      draw(g, period) {
        const peaks: Peak[] = [
          [210, 330, 260],
          [610, 260, 230],
          [1010, 370, 290],
          [1390, 280, 200],
        ];
        drawPeaks(g, 90, peaks, 0x44559c, 0xb9c9f2);
        drawGround(
          g,
          [
            [0, 88],
            [period, 88],
          ],
          0x44559c,
        );
      },
    },
    {
      parallax: 0.15,
      drift: 0,
      period: 1600,
      draw(g, period) {
        const peaks: Peak[] = [
          [400, 230, 230],
          [830, 190, 200],
          [1250, 250, 240],
        ];
        drawPeaks(g, 170, peaks, 0x3a4988, 0x93a8e0);
        drawGround(
          g,
          [
            [0, 168],
            [period, 168],
          ],
          0x3a4988,
        );
      },
    },
    {
      parallax: 0.34,
      drift: 0,
      period: 1600,
      draw(g, period) {
        for (const x of [60, 118, 160, 420, 470, 700, 980, 1030, 1078, 1340, 1500]) {
          const y = 238 - hillHeight(x, period, NEAR_WAVES);
          drawPine(g, x, y + 10, 78 + ((x * 7) % 34), 0x2b3873);
        }
        drawHills(g, period, 0x6f85c6, 238, NEAR_WAVES);
      },
    },
  ],
  surface: SNOW,
  nailable: NAILABLE,
  hard: HARD,
  drawMaterial(g, width, nailDepth, rng) {
    // Snow that hangs from the edge, and facets of ice.
    const count = Math.max(3, Math.round(width / 26));
    const step = width / count;
    g.fillStyle(SNOW);
    for (let i = 0; i < count; i++) {
      g.fillRoundedRect(i * step, 6, step, 16 + ((i * 5) % 3) * 6, Math.min(10, step / 2));
    }
    for (let y = 58; y < 900; y += rng.int(46, 78)) {
      const size = rng.range(12, 22);
      if (y < nailDepth && y + size > nailDepth - 8) continue;
      g.fillStyle(y < nailDepth ? mixColors(NAILABLE, HARD, 0.25) : mixColors(HARD, SKY, 0.25));
      const x = rng.range(8, width - 10 - size);
      g.fillTriangle(x, y + size, x + size, y + size * 0.7, x + size * 0.6, y);
    }
  },
  particles: 'snow',
  weather: 0xdce8ff,
  dust: 0xffffff,
  music: {
    tempo: 88,
    root: 123.47,
    chords: [
      [0, 3, 7],
      [8, 12, 15],
      [3, 7, 10],
      [10, 14, 17],
    ],
    melody: [15, null, null, null, 19, null, 17, 15, null, null, 14, null, 10, null, null, null],
    wave: 'sine',
  },
};
