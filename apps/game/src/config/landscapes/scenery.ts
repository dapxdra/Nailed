import { mixColors } from '../../view/colors.ts';
import type { BackgroundLayer, Graphics } from './Landscape.ts';

/** Everything below the horizon is covered down to here. */
export const GROUND_DEPTH = 1600;

export type Wave = readonly [amplitude: number, cycles: number, phase: number];

/** Height of a hill. Whole cycles per period, so both ends match. */
export function hillHeight(x: number, period: number, waves: readonly Wave[]): number {
  let height = 0;
  for (const [amplitude, cycles, phase] of waves) {
    height += amplitude * Math.sin((x / period) * Math.PI * 2 * cycles + phase);
  }
  return height;
}

/** Fills from a line to the bottom. The line must start at 0 and end at the period. */
export function drawGround(
  g: Graphics,
  line: readonly (readonly [x: number, y: number])[],
  color: number,
): void {
  g.fillStyle(color).beginPath();
  const first = line[0];
  const last = line.at(-1);
  if (!first || !last) return;
  // One pixel more on each side hides the seam between copies.
  g.moveTo(first[0] - 1, GROUND_DEPTH);
  g.lineTo(first[0] - 1, first[1]);
  for (const [x, y] of line) g.lineTo(x, y);
  g.lineTo(last[0] + 1, last[1]);
  g.lineTo(last[0] + 1, GROUND_DEPTH);
  g.closePath();
  g.fillPath();
}

export function drawHills(
  g: Graphics,
  period: number,
  color: number,
  y: number,
  waves: readonly Wave[],
): void {
  const line: [number, number][] = [];
  for (let x = 0; x <= period; x += 20) line.push([x, y - hillHeight(x, period, waves)]);
  drawGround(g, line, color);
}

export function drawCloud(g: Graphics, x: number, y: number, size: number, color: number): void {
  g.fillStyle(color);
  for (const [px, py, r] of [
    [-1.5, 0.12, 0.42],
    [-0.8, -0.22, 0.62],
    [0.1, -0.5, 0.85],
    [1, -0.15, 0.62],
    [1.65, 0.14, 0.4],
  ] as const) {
    g.fillCircle(x + px * size, y + py * size, r * size);
  }
  g.fillRoundedRect(x - 1.9 * size, y - 0.02 * size, 3.95 * size, 0.55 * size, 0.27 * size);
}

export function drawPine(g: Graphics, x: number, y: number, size: number, color: number): void {
  g.fillStyle(color);
  for (let i = 0; i < 3; i++) {
    const width = size * (0.62 - i * 0.14);
    const base = y - size * (0.1 + i * 0.36);
    g.fillTriangle(x - width / 2, base, x + width / 2, base, x, base - size * 0.62);
  }
}

/** Simple hills with the colors of a stage whose art is not made yet. */
export function provisionalLayers(sky: number, ground: number): BackgroundLayer[] {
  const strips: readonly [parallax: number, y: number, amount: number, waves: Wave[]][] = [
    [
      0.06,
      -40,
      0.22,
      [
        [60, 3, 0.4],
        [24, 7, 2],
      ],
    ],
    [
      0.16,
      60,
      0.4,
      [
        [40, 2, 1.1],
        [16, 5, 0.2],
      ],
    ],
    [
      0.34,
      170,
      0.6,
      [
        [30, 3, 3.4],
        [12, 7, 1.4],
      ],
    ],
  ];
  return strips.map(([parallax, y, amount, waves]) => ({
    parallax,
    drift: 0,
    period: 1600,
    draw: (g, period) => drawHills(g, period, mixColors(sky, ground, amount), y, waves),
  }));
}
