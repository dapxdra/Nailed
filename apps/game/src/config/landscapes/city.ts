import { mixColors } from '../../view/colors.ts';
import type { Graphics, Landscape } from './Landscape.ts';
import { drawGround } from './scenery.ts';

const SKY = 0x1b1446;
const SURFACE = 0x6cf5e4;
const NAILABLE = 0xa79bff;
const HARD = 0x4a3bb0;

/** At night the light of the streets makes what is far look lighter. */
const FAR = 0x35297f;
const MIDDLE = 0x2a1f69;
const NEAR = 0x140e38;
const LIT = 0xffd46b;
const LIT_SOFT = 0xffb57a;
const BEACON = 0xff6b5e;

/** Where it starts, how tall it is over the ground, its width and how its roof ends. */
type Building = readonly [
  x: number,
  height: number,
  width: number,
  roof?: 'antenna' | 'step' | 'slope' | 'tank',
];

const FAR_BUILDINGS: readonly Building[] = [
  [20, 210, 90, 'step'],
  [120, 150, 110],
  [240, 280, 80, 'antenna'],
  [330, 180, 120, 'slope'],
  [470, 240, 90],
  [570, 140, 130],
  [710, 300, 84, 'step'],
  [810, 190, 100],
  [930, 250, 92, 'antenna'],
  [1040, 160, 120],
  [1180, 270, 88, 'slope'],
  [1290, 200, 104],
  [1410, 230, 80, 'step'],
  [1505, 150, 90],
];
const MIDDLE_BUILDINGS: readonly Building[] = [
  [40, 190, 120, 'antenna'],
  [200, 120, 130, 'tank'],
  [370, 230, 104, 'step'],
  [520, 150, 140],
  [700, 210, 112, 'slope'],
  [850, 110, 150, 'tank'],
  [1040, 240, 108, 'antenna'],
  [1190, 140, 130],
  [1360, 200, 116, 'step'],
  [1490, 110, 100],
];
const NEAR_BUILDINGS: readonly Building[] = [
  [0, 96, 190, 'tank'],
  [240, 140, 150],
  [440, 70, 230, 'antenna'],
  [720, 128, 170, 'tank'],
  [940, 84, 210],
  [1200, 146, 150, 'antenna'],
  [1390, 78, 180, 'tank'],
];
const MIDDLE_GROUND = 150;

/** The same number for the same place, to choose what is lit. */
function chance(a: number, b: number): number {
  const value = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function drawBuilding(
  g: Graphics,
  ground: number,
  [x, height, width, roof]: Building,
  color: number,
): void {
  const top = ground - height;
  const center = x + width / 2;
  g.fillStyle(color).fillRect(x, top, width, height + 4);
  switch (roof) {
    case 'antenna':
      g.fillRect(center - width * 0.22, top - 14, width * 0.44, 16);
      g.fillRect(center - 2.5, top - 66, 5, 56);
      g.fillRect(center - 11, top - 40, 22, 4);
      break;
    case 'step':
      g.fillRect(x + width * 0.16, top - 22, width * 0.68, 24);
      g.fillRect(x + width * 0.34, top - 42, width * 0.32, 24);
      break;
    case 'slope':
      g.fillTriangle(x, top + 1, x + width, top + 1, x + width, top - width * 0.42);
      break;
    case 'tank':
      // A water tank over its legs.
      g.fillRect(center - 21, top - 16, 5, 18).fillRect(center + 16, top - 16, 5, 18);
      g.fillRoundedRect(center - 25, top - 50, 50, 36, 4);
      g.fillTriangle(center - 29, top - 48, center + 29, top - 48, center, top - 66);
      break;
    default:
      g.fillRect(x + width * 0.62, top - 12, width * 0.2, 14);
  }
}

/** Calls with every window of a building, by its position and number. */
function forWindows(
  ground: number,
  [x, height, width]: Building,
  onWindow: (x: number, y: number, id: number) => void,
): void {
  const columns = Math.floor((width - 14) / 19);
  const left = x + (width - columns * 19 + 9) / 2;
  let id = 0;
  for (let y = ground - height + 16; y < ground + 150; y += 25) {
    for (let i = 0; i < columns; i++) onWindow(left + i * 19, y, id++);
  }
}

function drawStar(g: Graphics, x: number, y: number, size: number): void {
  const thin = size * 0.24;
  g.fillTriangle(x - thin, y, x + thin, y, x, y - size);
  g.fillTriangle(x - thin, y, x + thin, y, x, y + size);
  g.fillTriangle(x, y - thin, x, y + thin, x - size, y);
  g.fillTriangle(x, y - thin, x, y + thin, x + size, y);
}

const SHOOTING_PERIOD = 9;

function drawSky(g: Graphics, time: number, period: number): void {
  for (let i = 0; i < 9; i++) {
    const shine = 0.5 + 0.5 * Math.sin(time * (1.1 + (i % 3) * 0.35) + i * 2.1);
    g.fillStyle(0xfff3c4, 0.25 + 0.75 * shine);
    drawStar(g, 90 + ((i * 611) % (period - 180)), -760 + ((i * 197) % 560), 7 + 4 * shine);
  }
  const t = (time % SHOOTING_PERIOD) / 0.9;
  if (t > 1) return;
  const turn = Math.floor(time / SHOOTING_PERIOD);
  const x = 260 + ((turn * 523) % (period - 700)) + t * 330;
  const y = -640 + ((turn * 131) % 240) + t * 120;
  const alpha = Math.sin(t * Math.PI);
  g.fillStyle(0xffffff, alpha * 0.8).fillTriangle(x, y - 2.5, x, y + 2.5, x - 96, y - 35);
  g.fillStyle(0xffffff, alpha).fillCircle(x, y, 3.5);
}

/** Some windows are turned on and off, and the antennas have a slow red light. */
function drawLife(g: Graphics, time: number): void {
  MIDDLE_BUILDINGS.forEach((building, b) => {
    const [x, height, width, roof] = building;
    if (roof === 'antenna') {
      const shine = 0.5 + 0.5 * Math.sin(time * 2.2 + b);
      const y = MIDDLE_GROUND - height - 66;
      g.fillStyle(BEACON, 0.25 * shine).fillCircle(x + width / 2, y, 12);
      g.fillStyle(BEACON, 0.35 + 0.65 * shine).fillCircle(x + width / 2, y, 4.5);
    }
    forWindows(MIDDLE_GROUND, building, (left, top, id) => {
      if (chance(b + 1, id) < 0.93) return;
      // Each one with its own hours.
      if (Math.sin(time * 0.35 + id * 1.7 + b) > 0) return;
      g.fillStyle(LIT, 0.8).fillRect(left, top, 10, 13);
    });
  });
}

export const CITY: Landscape = {
  id: 'city',
  name: 'Ciudad nocturna',
  sky: SKY,
  light: {
    x: 0.74,
    y: -330,
    draw(g) {
      g.fillStyle(0xfff3c4, 0.1).fillCircle(0, 0, 104);
      g.fillStyle(0xfff3c4).fillCircle(0, 0, 68);
      g.fillStyle(0xf0dfa0);
      g.fillCircle(-24, -18, 14).fillCircle(22, 14, 18).fillCircle(-14, 30, 8);
      g.fillCircle(20, -32, 7);
    },
  },
  layers: [
    {
      parallax: 0.01,
      drift: 0,
      period: 1700,
      draw(g, period) {
        g.fillStyle(0xcfc6ff);
        for (let i = 0; i < 54; i++) {
          const size = i % 5 === 0 ? 4.5 : 3;
          g.fillRect((i * 397) % period, -900 + ((i * 263) % 800), size, size);
        }
      },
      animate: drawSky,
    },
    {
      parallax: 0.05,
      drift: 0,
      period: 1600,
      draw(g, period) {
        for (const building of FAR_BUILDINGS) drawBuilding(g, 60, building, FAR);
        drawGround(
          g,
          [
            [0, 60],
            [period, 60],
          ],
          FAR,
        );
        g.fillStyle(mixColors(FAR, LIT_SOFT, 0.35));
        FAR_BUILDINGS.forEach(([x, height, width], b) => {
          for (let i = 0; i < 9; i++) {
            const left = x + 10 + chance(b, i) * (width - 26);
            g.fillRect(left, 60 - height + 14 + i * 21, 6, 8);
          }
        });
      },
    },
    {
      parallax: 0.15,
      drift: 0,
      period: 1600,
      draw(g, period) {
        for (const building of MIDDLE_BUILDINGS) drawBuilding(g, MIDDLE_GROUND, building, MIDDLE);
        drawGround(
          g,
          [
            [0, MIDDLE_GROUND],
            [period, MIDDLE_GROUND],
          ],
          MIDDLE,
        );
        MIDDLE_BUILDINGS.forEach((building, b) => {
          forWindows(MIDDLE_GROUND, building, (x, y, id) => {
            const lit = chance(b + 1, id);
            if (lit > 0.93 || lit < 0.42) return;
            const on = lit > 0.72;
            const light = lit > 0.88 ? LIT_SOFT : LIT;
            g.fillStyle(mixColors(MIDDLE, on ? light : HARD, on ? 0.75 : 0.35));
            g.fillRect(x, y, 10, 13);
          });
        });
      },
      animate: drawLife,
    },
    {
      parallax: 0.34,
      drift: 0,
      period: 1600,
      draw(g, period) {
        const ground = 262;
        for (const building of NEAR_BUILDINGS) drawBuilding(g, ground, building, NEAR);
        drawGround(
          g,
          [
            [0, ground],
            [period, ground],
          ],
          NEAR,
        );
        // Edges lit by the moon.
        g.fillStyle(mixColors(NEAR, HARD, 0.6));
        for (const [x, height, width] of NEAR_BUILDINGS) g.fillRect(x, ground - height, width, 5);
        NEAR_BUILDINGS.forEach(([x, height, width], b) => {
          for (let i = 0; i < Math.floor((width - 24) / 34); i++) {
            for (let row = 0; row < 10; row++) {
              const lit = chance(b + 20, i * 7 + row);
              if (lit < 0.5) continue;
              g.fillStyle(lit > 0.8 ? mixColors(NEAR, LIT, 0.8) : mixColors(NEAR, HARD, 0.45));
              const left = x + 16 + i * 34;
              const top = ground - height + 24 + row * 44;
              g.fillRoundedRect(left, top, 20, 25, 2);
              g.fillStyle(NEAR).fillRect(left + 9, top, 2, 25);
            }
          }
        });
      },
    },
  ],
  surface: SURFACE,
  nailable: NAILABLE,
  hard: HARD,
  drawMaterial(g, width, nailDepth, rng) {
    // The neon of the edge shines on the wall.
    g.fillStyle(SURFACE, 0.45).fillRect(0, 16, width, 5);
    g.fillStyle(SURFACE, 0.2).fillRect(0, 21, width, 8);
    // Metal panels.
    const seam = mixColors(NAILABLE, HARD, 0.32);
    for (const y of [54, 94]) {
      g.fillStyle(seam).fillRect(0, y, width, 4);
      for (const x of [14, width - 14]) g.fillCircle(x, y + 17, 3.5);
    }
    g.fillStyle(seam).fillRect(Math.round(width * rng.range(0.35, 0.65)), 58, 4, 36);
    // Windows below, where nothing can be nailed.
    const columns = Math.max(2, Math.floor((width - 12) / 27));
    const left = (width - columns * 27 + 11) / 2;
    for (let y = nailDepth + 20; y < 900; y += 38) {
      for (let i = 0; i < columns; i++) {
        const lit = rng.next() < 0.3;
        g.fillStyle(lit ? LIT : mixColors(HARD, 0x000000, 0.3));
        g.fillRoundedRect(left + i * 27, y, 16, 21, 2);
      }
    }
  },
  weather: 0xa9c4ff,
  dust: 0xc9c2ff,
  music: {
    tempo: 118,
    root: 116.54,
    chords: [
      [0, 3, 7],
      [-4, 0, 3],
      [3, 7, 10],
      [-2, 2, 5],
    ],
    melody: [12, null, 12, 15, null, 19, null, 17, 15, null, 14, null, 10, null, 14, null],
    wave: 'square',
  },
};
